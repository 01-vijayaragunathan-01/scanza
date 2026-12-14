import type { PlatformRole } from '@scanzaa/shared';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { tenantSiteUrl } from '../src/lib/tenantUrl';
import { signAccessToken } from '../src/lib/tokens';
import { restaurantUploadDir, uploadRoot } from '../src/lib/uploads';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let adminId: string, admin: string;
let A: { id: string; slug: string }, B: { id: string; slug: string };
let manager: string, waiter: string, managerB: string;

const tables = (rid = A.id) => `/api/v1/restaurants/${rid}/tables`;
type T = {
  id: string;
  label: string;
  qrToken: string;
  qrUrl: string;
  isActive: boolean;
  seats: number;
};

async function memberCookie(rid: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF') {
  const u = await createTestUser();
  await addMember(u.id, rid, role);
  return cookie(u.id);
}
async function newTable(label: string, rid = A.id, c = manager): Promise<T> {
  const res = await request(app).post(tables(rid)).set('Cookie', c).send({ label });
  expect(res.status).toBe(201);
  return res.body.data as T;
}
const scan = (token: string) => request(app).get(`/api/v1/public/tables/${token}`);
/** Counts page objects in a pdfkit PDF (object dictionaries are not compressed). */
const pdfPages = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page[^s]/g) ?? []).length;
const pdfImages = (pdf: Buffer) =>
  (pdf.toString('latin1').match(/\/Subtype \/Image/g) ?? []).length;

/** supertest: collect binary bodies (pdf/png) into a Buffer. */
const binary = (res: request.Response, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

beforeAll(async () => {
  adminId = (await createTestUser({ platformRole: 'ADMIN' })).id;
  admin = cookie(adminId, 'ADMIN');
  A = await createTestRestaurant(adminId);
  B = await createTestRestaurant(adminId);
  manager = await memberCookie(A.id, 'MANAGER');
  waiter = await memberCookie(A.id, 'WAITER');
  managerB = await memberCookie(B.id, 'MANAGER');
});

afterAll(async () => {
  await rm(uploadRoot(), { recursive: true, force: true });
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('table CRUD', () => {
  it('creates with a 12-char token and the tenant QR url; labels unique (any case); logged', async () => {
    const t = await newTable('T1');
    expect(t).toMatchObject({ label: 'T1', seats: 4, isActive: true });
    expect(t.qrToken).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(t.qrUrl).toBe(`${tenantSiteUrl(A.slug)}/t/${t.qrToken}`);
    expect(
      (await request(app).post(tables()).set('Cookie', manager).send({ label: 't1' })).status,
    ).toBe(409);
    expect(
      await prisma.activityLog.count({ where: { action: 'table.create', entityId: t.id } }),
    ).toBe(1);
  });

  it('waiters can list tables but not change them', async () => {
    expect((await request(app).get(tables()).set('Cookie', waiter)).status).toBe(200);
    expect(
      (await request(app).post(tables()).set('Cookie', waiter).send({ label: 'W1' })).status,
    ).toBe(403);
    expect((await request(app).get(tables()).set('Cookie', managerB)).status).toBe(403);
  });

  it('bulk creates T1..T12, skips existing labels, lists in natural order', async () => {
    const res = await request(app)
      .post(`${tables()}/bulk`)
      .set('Cookie', manager)
      .send({ prefix: 'T', from: 1, to: 12 });
    expect(res.status).toBe(201);
    expect(res.body.data.skipped).toEqual(['T1']);
    expect(res.body.data.created).toHaveLength(11);
    const tokens = new Set(res.body.data.created.map((t: T) => t.qrToken));
    expect(tokens.size).toBe(11);

    const list = await request(app).get(tables()).query({ search: 'T' }).set('Cookie', waiter);
    expect(list.body.data.map((t: T) => t.label)).toEqual(
      Array.from({ length: 12 }, (_, i) => `T${i + 1}`),
    );
    expect(list.body.meta).toMatchObject({ total: 12, limit: 100 });
    const page2 = await request(app)
      .get(tables())
      .query({ search: 'T', limit: 5, page: 2 })
      .set('Cookie', waiter);
    expect(page2.body.data.map((t: T) => t.label)).toEqual(['T6', 'T7', 'T8', 'T9', 'T10']);

    const spaced = await request(app)
      .post(`${tables()}/bulk`)
      .set('Cookie', manager)
      .send({ prefix: 'Patio ', from: 1, to: 2 });
    expect(spaced.body.data.created.map((t: T) => t.label)).toEqual(['Patio 1', 'Patio 2']);

    for (const body of [
      { prefix: 'T', from: 5, to: 4 },
      { prefix: 'T', from: 1, to: 101 },
      { prefix: ' T', from: 1, to: 2 },
    ]) {
      expect(
        (await request(app).post(`${tables()}/bulk`).set('Cookie', manager).send(body)).status,
      ).toBe(400);
    }
  });

  it('updates label/seats/active and refuses a taken label', async () => {
    const t = await newTable('Rooftop 1');
    const res = await request(app)
      .patch(`${tables()}/${t.id}`)
      .set('Cookie', manager)
      .send({ label: 'Rooftop A', seats: 6, isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ label: 'Rooftop A', seats: 6, isActive: false });
    expect(
      (await request(app).patch(`${tables()}/${t.id}`).set('Cookie', manager).send({ label: 'T2' }))
        .status,
    ).toBe(409);
    expect(
      (await request(app).patch(`${tables()}/${t.id}`).set('Cookie', manager).send({ seats: 0 }))
        .status,
    ).toBe(400);
  });

  it('deletes unused tables; tables with sessions must be disabled instead', async () => {
    const unused = await newTable('Temp');
    expect(
      (await request(app).delete(`${tables()}/${unused.id}`).set('Cookie', manager)).status,
    ).toBe(200);
    const used = await newTable('Used');
    expect((await scan(used.qrToken)).status).toBe(200);
    const res = await request(app).delete(`${tables()}/${used.id}`).set('Cookie', manager);
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual({ sessions: 1 });
  });
});

describe('QR codes', () => {
  it('regenerating changes the token: old QR stops working, new one works, logged', async () => {
    const t = await newTable('Regen');
    const res = await request(app).post(`${tables()}/${t.id}/regenerate-qr`).set('Cookie', manager);
    expect(res.status).toBe(200);
    expect(res.body.data.qrToken).not.toBe(t.qrToken);
    expect((await scan(t.qrToken)).status).toBe(404);
    expect((await scan(res.body.data.qrToken)).status).toBe(200);
    expect(
      await prisma.activityLog.count({ where: { action: 'table.regenerateQr', entityId: t.id } }),
    ).toBe(1);
  });

  it('serves PNG and SVG, inline or as a download', async () => {
    const t = await newTable('Q1');
    const png = await request(app)
      .get(`${tables()}/${t.id}/qr.png`)
      .set('Cookie', manager)
      .buffer(true)
      .parse(binary);
    expect(png.status).toBe(200);
    expect(png.headers['content-type']).toBe('image/png');
    expect(png.headers['cache-control']).toBe('private, no-cache');
    expect((await sharp(png.body as Buffer).metadata()).width).toBe(600);

    const svg = await request(app)
      .get(`${tables()}/${t.id}/qr.svg`)
      .query({ download: 'true' })
      .set('Cookie', manager)
      .buffer(true)
      .parse(binary);
    expect(svg.status).toBe(200);
    expect(svg.headers['content-type']).toContain('image/svg+xml');
    expect(svg.headers['content-disposition']).toBe(`attachment; filename="${A.slug}-Q1.svg"`);
    expect((svg.body as Buffer).toString()).toContain('<svg');
    expect(
      (await request(app).get(`${tables()}/${t.id}/qr.png`).set('Cookie', waiter)).status,
    ).toBe(403);
  });

  it('builds an A4 sheet: 6 cards per page, active tables only, optional ids, logo included', async () => {
    const r = await createTestRestaurant(adminId);
    await request(app)
      .post(`${tables(r.id)}/bulk`)
      .set('Cookie', admin)
      .send({ prefix: 'T', from: 1, to: 8 });
    const t9 = await newTable('T9', r.id, admin);
    await request(app)
      .patch(`${tables(r.id)}/${t9.id}`)
      .set('Cookie', admin)
      .send({ isActive: false });

    const sheet = await request(app)
      .get(`${tables(r.id)}/qr-sheet.pdf`)
      .set('Cookie', admin)
      .buffer(true)
      .parse(binary);
    expect(sheet.status).toBe(200);
    expect(sheet.headers['content-type']).toBe('application/pdf');
    const pdf = sheet.body as Buffer;
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdfPages(pdf)).toBe(2); // 8 active → 6 + 2
    expect(pdfImages(pdf)).toBe(16); // each QR PNG = image + alpha mask

    // Logo from this restaurant's uploads is drawn on every card.
    const name = 'logo1234567890ab.webp';
    await mkdir(restaurantUploadDir(r.id), { recursive: true });
    await sharp({ create: { width: 200, height: 200, channels: 3, background: '#dc2626' } })
      .webp()
      .toFile(path.join(restaurantUploadDir(r.id), name));
    await prisma.restaurant.update({
      where: { id: r.id },
      data: { logoUrl: `${env.UPLOAD_PUBLIC_URL}/${r.id}/${name}` },
    });
    const list = await request(app).get(tables(r.id)).set('Cookie', admin);
    const ids = list.body.data
      .slice(0, 2)
      .map((t: T) => t.id)
      .join(',');
    const two = await request(app)
      .get(`${tables(r.id)}/qr-sheet.pdf`)
      .query({ ids })
      .set('Cookie', admin)
      .buffer(true)
      .parse(binary);
    expect(two.status).toBe(200);
    expect(pdfPages(two.body as Buffer)).toBe(1);
    expect(pdfImages(two.body as Buffer)).toBeGreaterThan(4); // 2 QRs (2 objects each) + logo

    const foreign = await request(app)
      .get(`${tables(r.id)}/qr-sheet.pdf`)
      .query({ ids: t9.id + ',nope' })
      .set('Cookie', admin);
    expect(foreign.status).toBe(404);
  });
});

describe('tenant isolation', () => {
  it("a manager of B cannot touch A's tables", async () => {
    const t = await newTable('Iso');
    expect(
      (await request(app).patch(`${tables()}/${t.id}`).set('Cookie', managerB).send({ seats: 2 }))
        .status,
    ).toBe(403);
    const viaB = `${tables(B.id)}/${t.id}`;
    expect((await request(app).patch(viaB).set('Cookie', managerB).send({ seats: 2 })).status).toBe(
      404,
    );
    expect((await request(app).delete(viaB).set('Cookie', managerB)).status).toBe(404);
    expect((await request(app).post(`${viaB}/regenerate-qr`).set('Cookie', managerB)).status).toBe(
      404,
    );
    expect((await request(app).get(`${viaB}/qr.png`).set('Cookie', managerB)).status).toBe(404);
    expect(
      (
        await request(app)
          .get(`${tables(B.id)}/qr-sheet.pdf`)
          .query({ ids: t.id })
          .set('Cookie', managerB)
      ).status,
    ).toBe(404);
    const row = await prisma.table.findUniqueOrThrow({ where: { id: t.id } });
    expect(row).toMatchObject({ seats: 4, qrToken: t.qrToken });
  });
});

describe('GET /public/tables/:qrToken', () => {
  it('returns restaurant, table and one shared open session', async () => {
    const t = await newTable('Scan');
    const first = await scan(t.qrToken);
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.body.data).toMatchObject({
      restaurant: { slug: A.slug },
      table: { id: t.id, label: 'Scan' },
    });
    expect(first.body.data.restaurant).toMatchObject({ qrOrdering: true, waiterOrdering: true });
    expect(first.body.data.restaurant.id).toBeUndefined();
    expect(typeof first.body.data.openSessionId).toBe('string');
    expect((await scan(t.qrToken)).body.data.openSessionId).toBe(first.body.data.openSessionId);
    // The staff list shows the table as occupied.
    const list = await request(app).get(tables()).query({ search: 'Scan' }).set('Cookie', waiter);
    expect(list.body.data[0].openSession.id).toBe(first.body.data.openSessionId);
  });

  it('simultaneous first scans share one session', async () => {
    const t = await newTable('Race');
    const results = await Promise.all(Array.from({ length: 5 }, () => scan(t.qrToken)));
    expect(new Set(results.map((r) => r.body.data.openSessionId)).size).toBe(1);
    expect(await prisma.tableSession.count({ where: { tableId: t.id } })).toBe(1);
  });

  it('disabled tables, QR ordering off, unavailable restaurants and bad tokens', async () => {
    const off = await newTable('Off');
    await request(app)
      .patch(`${tables()}/${off.id}`)
      .set('Cookie', manager)
      .send({ isActive: false });
    const disabled = await scan(off.qrToken);
    expect(disabled.status).toBe(404);
    expect(disabled.body.error.code).toBe('TABLE_UNAVAILABLE');

    const w = await createTestRestaurant(adminId);
    await prisma.restaurant.update({ where: { id: w.id }, data: { qrOrdering: false } });
    const wt = await newTable('W1', w.id, admin);
    const viewOnly = await scan(wt.qrToken);
    expect(viewOnly.status).toBe(200);
    expect(viewOnly.body.data).toMatchObject({ openSessionId: null });
    expect(viewOnly.body.data.restaurant.qrOrdering).toBe(false);
    expect(await prisma.tableSession.count({ where: { tableId: wt.id } })).toBe(0);

    await prisma.restaurant.update({ where: { id: w.id }, data: { status: 'DRAFT' } });
    const draft = await scan(wt.qrToken);
    expect(draft.status).toBe(404);
    expect(draft.body.error.code).toBe('RESTAURANT_NOT_PUBLISHED');

    expect((await scan('not a token!')).status).toBe(400);
    expect((await scan('AAAAAAAAAAAA')).status).toBe(404);
  });
});
