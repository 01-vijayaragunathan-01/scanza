import { fssaiProblem, gstinCheckChar, gstinProblem, type PlatformRole } from '@scanzaa/shared';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Billing settings & compliance (SCANZAA.md Prompt 23). */
const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

// Published sample GSTINs (Maharashtra 27, Karnataka 29) with valid check characters.
const GSTIN_MH = '27AAPFU0939F1ZV';
const GSTIN_KA = '29AAGCB7383J1Z4';
const FSSAI = '10019022000123';

let rid: string;
let admin: string, owner: string, manager: string, cashier: string, waiter: string, chef: string;
const B = (path = '') => `/api/v1/restaurants/${rid}/billing${path}`;

async function member(role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF' | 'CASHIER') {
  const u = await createTestUser({ name: `B ${role}` });
  await addMember(u.id, rid, role);
  return cookie(u.id);
}

beforeAll(async () => {
  const a = await createTestUser({ platformRole: 'ADMIN' });
  admin = cookie(a.id, 'ADMIN');
  rid = (await createTestRestaurant(a.id)).id;
  owner = await member('OWNER');
  manager = await member('MANAGER');
  cashier = await member('CASHIER');
  waiter = await member('WAITER');
  chef = await member('CHEF');
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('GSTIN / FSSAI checks (shared)', () => {
  it('accepts real GSTINs and catches typos, made-up numbers and the wrong state', () => {
    expect(gstinProblem(GSTIN_MH)).toBeNull();
    expect(gstinProblem(GSTIN_KA.toLowerCase())).toBeNull();
    expect(gstinCheckChar(GSTIN_MH.slice(0, 14))).toBe('V');
    expect(gstinProblem('27AAPFU0939F1ZX')).toMatch(/typo/);
    expect(gstinProblem('99AAPFU0939F1ZV')).toMatch(/state code/);
    expect(gstinProblem('27AAPFU0939F1Z')).toMatch(/15 characters/);
    expect(gstinProblem('27AAPFU0939F1XV')).toMatch(/look like a GSTIN/);
    expect(gstinProblem(GSTIN_MH, '32')).toMatch(/Maharashtra, not Kerala/);
    expect(gstinProblem(GSTIN_MH, '27')).toBeNull();
  });

  it('accepts FSSAI licences / registrations and rejects fillers', () => {
    expect(fssaiProblem(FSSAI)).toBeNull();
    expect(fssaiProblem('2 1332 0300 01234')).toBeNull();
    expect(fssaiProblem('1234567890123')).toMatch(/14 digits/);
    expect(fssaiProblem('31234567890123')).toMatch(/start with 1/);
    expect(fssaiProblem('19912345678901')).toMatch(/state code/);
    expect(fssaiProblem('11111111111111')).toMatch(/real/);
  });
});

describe('GET / PATCH /restaurants/:rid/billing', () => {
  it('who may read and who may change billing settings', async () => {
    for (const c of [owner, manager, cashier, admin]) {
      const res = await request(app).get(B()).set('Cookie', c);
      expect(res.status).toBe(200);
    }
    expect((await request(app).get(B()).set('Cookie', waiter)).status).toBe(403);
    expect((await request(app).get(B()).set('Cookie', chef)).status).toBe(403);

    const defaults = (await request(app).get(B()).set('Cookie', owner)).body.data;
    expect(defaults).toMatchObject({
      gstin: null,
      fssaiNumber: null,
      complianceStatus: 'UNVERIFIED',
      paperWidth: 'MM_80',
      pricesIncludeTax: false,
    });
    expect(defaults.restaurant.taxPercent).toBe(5);

    for (const c of [manager, cashier]) {
      const res = await request(app).patch(B()).set('Cookie', c).send({ billFooter: 'Hi' });
      expect(res.status).toBe(403);
    }
    const ok = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ legalName: 'Test Foods Pvt Ltd', billFooter: 'Thank you!', billPrefix: 'tf' });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ legalName: 'Test Foods Pvt Ltd', billPrefix: 'TF' });
  });

  it('numbers need the declaration, must match the state, and reset verification when changed', async () => {
    const noDecl = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ gstin: GSTIN_MH, stateCode: '27' });
    expect(noDecl.status).toBe(400);
    expect(noDecl.body.error.code).toBe('DECLARATION_REQUIRED');

    const wrongState = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ gstin: GSTIN_MH, stateCode: '32', declaration: true });
    expect(wrongState.status).toBe(400);

    const badGstin = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ gstin: '27AAPFU0939F1ZX', declaration: true });
    expect(badGstin.status).toBe(400);

    const saved = await request(app).patch(B()).set('Cookie', owner).send({
      gstin: GSTIN_MH.toLowerCase(),
      stateCode: '27',
      fssaiNumber: FSSAI,
      fssaiExpiresOn: '2027-03-31',
      declaration: true,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({
      gstin: GSTIN_MH,
      fssaiNumber: FSSAI,
      fssaiExpiresOn: '2027-03-31',
      complianceStatus: 'UNVERIFIED',
    });
    const log = await prisma.activityLog.findFirst({
      where: { restaurantId: rid, action: 'billing.update' },
      orderBy: { createdAt: 'desc' },
    });
    expect(log?.meta).toMatchObject({ gstin: { from: null, to: GSTIN_MH }, complianceReset: true });

    // The Scanzaa team verifies; the owner can't.
    expect(
      (await request(app).post(B('/verify')).set('Cookie', owner).send({ status: 'VERIFIED' }))
        .status,
    ).toBe(403);
    const verified = await request(app)
      .post(B('/verify'))
      .set('Cookie', admin)
      .send({ status: 'VERIFIED', note: 'Checked on FoSCoS and GST portal' });
    expect(verified.status).toBe(200);
    expect(verified.body.data.complianceStatus).toBe('VERIFIED');
    expect(verified.body.data.verifiedBy).not.toBeNull();

    // Other edits keep the verification; a new FSSAI number puts it back to UNVERIFIED.
    const footer = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ billFooter: 'Visit again' });
    expect(footer.body.data.complianceStatus).toBe('VERIFIED');
    const renumbered = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ fssaiNumber: '21332030001234', declaration: true });
    expect(renumbered.body.data).toMatchObject({
      complianceStatus: 'UNVERIFIED',
      verifiedBy: null,
    });
  });

  it('platform admins filter restaurants by compliance', async () => {
    const list = await request(app)
      .get('/api/v1/restaurants')
      .query({ compliance: 'UNVERIFIED', limit: 100 })
      .set('Cookie', admin);
    expect(list.status).toBe(200);
    const mine = list.body.data.find((r: { id: string }) => r.id === rid);
    expect(mine.compliance).toEqual({ status: 'UNVERIFIED', hasGstin: true, hasFssai: true });
    const verified = await request(app)
      .get('/api/v1/restaurants')
      .query({ compliance: 'VERIFIED', limit: 100 })
      .set('Cookie', admin);
    expect(verified.body.data.some((r: { id: string }) => r.id === rid)).toBe(false);
  });
});

describe('POST /uploads/document', () => {
  const upload = (c: string, buf: Buffer, name: string, type: string) =>
    request(app)
      .post('/api/v1/uploads/document')
      .query({ restaurantId: rid })
      .set('Cookie', c)
      .attach('file', buf, { filename: name, contentType: type });

  it('keeps real PDFs, re-encodes images, refuses fakes and other roles', async () => {
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
    const res = await upload(owner, pdf, 'fssai.pdf', 'application/pdf');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ kind: 'pdf' });
    expect(res.body.data.url).toMatch(/\.pdf$/);

    const png = await sharp({
      create: { width: 40, height: 30, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    const img = await upload(owner, png, 'gst.png', 'image/png');
    expect(img.status).toBe(201);
    expect(img.body.data).toMatchObject({ kind: 'image' });

    const fake = await upload(owner, Buffer.from('not a pdf at all'), 'x.pdf', 'application/pdf');
    expect(fake.status).toBe(400);
    expect((await upload(manager, pdf, 'x.pdf', 'application/pdf')).status).toBe(403);

    // The certificate links must be this restaurant's own uploads.
    const linked = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ fssaiCertUrl: res.body.data.url });
    expect(linked.status).toBe(200);
    const foreign = await request(app)
      .patch(B())
      .set('Cookie', owner)
      .send({ gstCertUrl: 'https://example.com/fake.pdf' });
    expect(foreign.status).toBe(400);
  });
});
