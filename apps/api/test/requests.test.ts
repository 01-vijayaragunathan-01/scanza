import type { PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { cleanupTestData, createTestUser } from './helpers';

/** Prompt 35: website requests from Sales Executives, the team's queue, notes and files. */
const app = createApp();
const as = (userId: string, platformRole: PlatformRole | null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole })}`;
type Who = { id: string; cookie: string };
let admin: Who;
let sales: Who;
let other: Who;
let leadId = '';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const brief = {
  cuisine: 'Biryani · Arabian',
  address: '12 Main Road, Chennai',
  ordering: { qr: true, waiter: true, kiosk: true },
  tables: 10,
  staff: { managers: 1, cashiers: 0, waiters: 5, chefs: 10 },
  style: 'Green and gold',
  offers: 'Biryani 249 → 199 on Fridays',
  notes: '',
  files: [],
};

beforeAll(async () => {
  const mk = async (role: PlatformRole) => {
    const u = await createTestUser({ platformRole: role });
    return { id: u.id, cookie: as(u.id, role) };
  };
  admin = await mk('ADMIN');
  sales = await mk('SALES_EXECUTIVE');
  other = await mk('SALES_EXECUTIVE');
  const res = await request(app)
    .post('/api/v1/leads')
    .set('Cookie', sales.cookie)
    .send({ restaurantName: 'Request Test Biryani', contactName: 'Kareem', phone: '9876543210' });
  leadId = res.body.data.id;
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('website requests (Prompt 35)', () => {
  it('starts as an empty draft; only the lead’s own sales executive can see it', async () => {
    const r = await request(app).get(`/api/v1/leads/${leadId}/request`).set('Cookie', sales.cookie);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ stage: 'DRAFT', updatedAt: null, restaurant: null });
    const o = await request(app).get(`/api/v1/leads/${leadId}/request`).set('Cookie', other.cookie);
    expect(o.status).toBe(404);
  });

  it('cannot be sent before it is filled in', async () => {
    const r = await request(app)
      .post(`/api/v1/leads/${leadId}/request/submit`)
      .set('Cookie', sales.cookie);
    expect(r.status).toBe(400);
  });

  it('saves, adds a file, and logs both', async () => {
    const s = await request(app)
      .put(`/api/v1/leads/${leadId}/request`)
      .set('Cookie', sales.cookie)
      .send({ brief });
    expect(s.status).toBe(200);
    expect(s.body.data.brief).toMatchObject({ tables: 10, ordering: { kiosk: true } });

    const f = await request(app)
      .post(`/api/v1/leads/${leadId}/files`)
      .set('Cookie', sales.cookie)
      .attach('file', PNG, { filename: 'logo.png', contentType: 'image/png' });
    expect(f.status).toBe(201);
    expect(f.body.data.brief.files).toHaveLength(1);
    expect(f.body.data.brief.files[0]).toMatchObject({ name: 'logo.png', kind: 'image' });
    expect(f.body.data.brief.files[0].url).toContain(`/leads/${leadId}/`);

    const logs = await prisma.activityLog.findMany({
      where: { entityId: leadId, action: { in: ['lead.request.save', 'lead.file'] } },
    });
    expect(logs.map((l) => l.action).sort()).toEqual(['lead.file', 'lead.request.save']);
  });

  it('refuses files that were not uploaded for this lead', async () => {
    const r = await request(app)
      .put(`/api/v1/leads/${leadId}/request`)
      .set('Cookie', sales.cookie)
      .send({
        brief: { ...brief, files: [{ url: 'https://evil.example/x.pdf', name: 'x', kind: 'pdf' }] },
      });
    expect(r.status).toBe(400);
  });

  it('a draft is not in the team’s queue; sales cannot open the queue', async () => {
    const q = await request(app).get('/api/v1/platform/requests').set('Cookie', admin.cookie);
    expect(q.status).toBe(200);
    expect(q.body.data.some((r: { leadId: string }) => r.leadId === leadId)).toBe(false);
    const s = await request(app).get('/api/v1/platform/requests').set('Cookie', sales.cookie);
    expect(s.status).toBe(403);
  });

  it('sending puts it in the queue and moves the lead to Demo', async () => {
    const r = await request(app)
      .post(`/api/v1/leads/${leadId}/request/submit`)
      .set('Cookie', sales.cookie);
    expect(r.status).toBe(200);
    expect(r.body.data.stage).toBe('SUBMITTED');
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    expect(lead?.status).toBe('DEMO');

    const q = await request(app).get('/api/v1/platform/requests').set('Cookie', admin.cookie);
    const item = q.body.data.find((x: { leadId: string }) => x.leadId === leadId);
    expect(item).toMatchObject({
      stage: 'SUBMITTED',
      lead: { restaurantName: 'Request Test Biryani' },
      salesExecutive: { id: sales.id },
    });
  });

  it('only the team can start setup; then sales can no longer edit it', async () => {
    const s = await request(app)
      .post(`/api/v1/leads/${leadId}/request/start`)
      .set('Cookie', sales.cookie);
    expect(s.status).toBe(403);
    const a = await request(app)
      .post(`/api/v1/leads/${leadId}/request/start`)
      .set('Cookie', admin.cookie);
    expect(a.status).toBe(200);
    expect(a.body.data).toMatchObject({ stage: 'IN_SETUP', pickedUpBy: { id: admin.id } });

    const edit = await request(app)
      .put(`/api/v1/leads/${leadId}/request`)
      .set('Cookie', sales.cookie)
      .send({ brief });
    expect(edit.status).toBe(409);
  });

  it('the website prefill carries the requested ordering and address', async () => {
    const r = await request(app)
      .post(`/api/v1/leads/${leadId}/convert`)
      .set('Cookie', admin.cookie);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({
      address: '12 Main Road, Chennai',
      ordering: { qr: true, waiter: true, kiosk: true },
    });
  });

  it('notes: sales and the team talk on the lead; others cannot', async () => {
    const a = await request(app)
      .post(`/api/v1/leads/${leadId}/notes`)
      .set('Cookie', sales.cookie)
      .send({ body: 'Manager email: manager@example.com' });
    expect(a.status).toBe(201);
    const b = await request(app)
      .post(`/api/v1/leads/${leadId}/notes`)
      .set('Cookie', admin.cookie)
      .send({ body: 'Got it, building today' });
    expect(b.status).toBe(201);
    const list = await request(app)
      .get(`/api/v1/leads/${leadId}/notes`)
      .set('Cookie', sales.cookie);
    expect(list.body.data.map((n: { body: string }) => n.body)).toEqual([
      'Manager email: manager@example.com',
      'Got it, building today',
    ]);
    expect(list.body.data[1].author).toMatchObject({ id: admin.id, role: 'ADMIN' });
    const o = await request(app)
      .post(`/api/v1/leads/${leadId}/notes`)
      .set('Cookie', other.cookie)
      .send({ body: 'hi' });
    expect(o.status).toBe(404);
    const empty = await request(app)
      .post(`/api/v1/leads/${leadId}/notes`)
      .set('Cookie', sales.cookie)
      .send({ body: '   ' });
    expect(empty.status).toBe(400);
  });

  it('the overview counts requests by stage (sales: their own)', async () => {
    const s = await request(app).get('/api/v1/platform/overview').set('Cookie', sales.cookie);
    expect(s.body.data.requests).toEqual({ DRAFT: 0, SUBMITTED: 0, IN_SETUP: 1, LIVE: 0 });
    const o = await request(app).get('/api/v1/platform/overview').set('Cookie', other.cookie);
    expect(o.body.data.requests).toEqual({ DRAFT: 0, SUBMITTED: 0, IN_SETUP: 0, LIVE: 0 });
  });

  it('the leads list shows the request stage', async () => {
    const r = await request(app).get('/api/v1/leads').set('Cookie', sales.cookie);
    const lead = r.body.data.find((l: { id: string }) => l.id === leadId);
    expect(lead.requestStage).toBe('IN_SETUP');
  });
});
