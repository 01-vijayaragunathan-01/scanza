import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { cleanupTestData, createTestUser } from './helpers';

/** POST /public/leads: the landing page's "Get a demo" form. */

const app = createApp();
const URL = '/api/v1/public/leads';
// Each test sends from its own address (trust proxy = loopback, so supertest's X-Forwarded-For counts).
let ip = 10;
const from = () => `203.0.113.${ip++}`;
let n = 0;
const phone = () => `98${String(Date.now()).slice(-6)}${String(n++ % 100).padStart(2, '0')}`;
const valid = () => ({
  restaurantName: 'e2e-Lead Kitchen',
  contactName: 'Asha Test',
  phone: phone(),
  city: 'Kochi',
  email: '',
  message: 'Two floors, 24 tables.',
  website: '',
  formMs: 9000,
});

let salesId = '';
const savedAssignee = env.PUBLIC_LEAD_ASSIGNEE_EMAIL;

beforeAll(async () => {
  const sales = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
  salesId = sales.id;
  env.PUBLIC_LEAD_ASSIGNEE_EMAIL = sales.email; // leads land on the throwaway user, cleaned up after
});

afterAll(async () => {
  env.PUBLIC_LEAD_ASSIGNEE_EMAIL = savedAssignee;
  await cleanupTestData();
});

describe('POST /public/leads', () => {
  it('saves a NEW lead for the configured sales executive, without signing in', async () => {
    const body = valid();
    const res = await request(app).post(URL).set('X-Forwarded-For', from()).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ received: true });
    const lead = await prisma.lead.findFirst({ where: { phone: body.phone } });
    expect(lead).toMatchObject({
      restaurantName: body.restaurantName,
      contactName: body.contactName,
      city: 'Kochi',
      email: null,
      status: 'NEW',
      assignedToId: salesId,
    });
    expect(lead?.notes).toContain('Two floors, 24 tables.');
  });

  it('answers a bot exactly like a person but saves nothing (honeypot, too fast, repeat)', async () => {
    const honeypot = { ...valid(), website: 'http://spam.example' };
    const fast = { ...valid(), formMs: 300 };
    for (const body of [honeypot, fast]) {
      const res = await request(app).post(URL).set('X-Forwarded-For', from()).send(body);
      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({ received: true });
      expect(await prisma.lead.count({ where: { phone: body.phone } })).toBe(0);
    }
    const twice = valid();
    for (let i = 0; i < 2; i++) {
      const res = await request(app).post(URL).set('X-Forwarded-For', from()).send(twice);
      expect(res.status).toBe(201);
    }
    expect(await prisma.lead.count({ where: { phone: twice.phone } })).toBe(1);
  });

  it('validates the fields', async () => {
    const res = await request(app)
      .post(URL)
      .set('X-Forwarded-For', from())
      .send({ ...valid(), phone: '12', contactName: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('allows 5 requests per 10 minutes from one address', async () => {
    const addr = from();
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post(URL)
        .set('X-Forwarded-For', addr)
        .send({ ...valid(), website: 'x' }); // dropped, so nothing is saved
      expect(res.status).toBe(201);
    }
    const res = await request(app).post(URL).set('X-Forwarded-For', addr).send(valid());
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});
