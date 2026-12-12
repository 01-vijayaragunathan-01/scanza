import {
  canTransitionOrder,
  ORDER_TRANSITIONS,
  OrderStatus,
  type OrderStatus as OrderStatusT,
  type RestaurantRole,
} from '@scanzaa/shared';
import jwt from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE, JWT_AUDIENCE, JWT_ISSUER } from '../src/config/auth';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import {
  addMember,
  cleanupTestData,
  createTestRestaurant,
  createTestUser,
  TEST_PASSWORD,
} from './helpers';

/** Prompt 20 hardening: sign-in edge cases, the full order matrix, cross-tenant ids, public order rules. */

const app = createApp();
const cookie = (userId: string) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: null })}`;
let ipCounter = 1;
const nextIp = () => `10.20.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

let adminId: string;
let A: { id: string };
let B: { id: string };
let managerA: string;
let managerB: string;
let dishA: string;
let dishB: string;
let tableA: { id: string; qrToken: string };

async function member(rid: string, role: RestaurantRole) {
  const u = await createTestUser({ name: `T ${role}` });
  await addMember(u.id, rid, role);
  return cookie(u.id);
}
async function menu(rid: string) {
  const cat = await prisma.menuCategory.create({ data: { restaurantId: rid, name: 'Food' } });
  return (
    await prisma.dish.create({
      data: { restaurantId: rid, categoryId: cat.id, name: 'Dosa', priceInPaise: 9000 },
    })
  ).id;
}
/** A fresh table per test: the per-QR limit (10 orders a minute) would otherwise kick in. */
const freshTable = () =>
  prisma.table.create({
    data: { restaurantId: A.id, label: `T${nanoid(5)}`, qrToken: nanoid(12) },
  });
const placeOrder = (qrToken: string, body: unknown, ip = nextIp()) =>
  request(app)
    .post(`/api/v1/public/tables/${qrToken}/orders`)
    .set('X-Forwarded-For', ip)
    .send(body as object);

beforeAll(async () => {
  adminId = (await createTestUser({ platformRole: 'ADMIN' })).id;
  A = await createTestRestaurant(adminId);
  B = await createTestRestaurant(adminId);
  managerA = await member(A.id, 'MANAGER');
  managerB = await member(B.id, 'MANAGER');
  dishA = await menu(A.id);
  dishB = await menu(B.id);
  tableA = await prisma.table.create({
    data: { restaurantId: A.id, label: 'A1', qrToken: nanoid(12) },
  });
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

// ---------- auth ----------

describe('sign-in edge cases', () => {
  const login = (email: string, password = TEST_PASSWORD) =>
    request(app).post('/api/v1/auth/login').send({ email, password });

  it('a disabled account is told so; a deleted one looks like a wrong password', async () => {
    const disabled = await createTestUser();
    await prisma.user.update({ where: { id: disabled.id }, data: { isActive: false } });
    const res = await login(disabled.email);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');

    const deleted = await createTestUser();
    await prisma.user.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    const gone = await login(deleted.email);
    expect(gone.status).toBe(401);
    expect(gone.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('a disabled member loses restaurant access at once, without waiting for the token to expire', async () => {
    const u = await createTestUser();
    await addMember(u.id, A.id, 'MANAGER');
    const c = cookie(u.id);
    expect(
      (await request(app).get(`/api/v1/restaurants/${A.id}/dishes`).set('Cookie', c)).status,
    ).toBe(200);
    await prisma.user.update({ where: { id: u.id }, data: { isActive: false } });
    expect(
      (await request(app).get(`/api/v1/restaurants/${A.id}/dishes`).set('Cookie', c)).status,
    ).toBe(403);
  });

  it('refuses forged tokens: alg none, wrong audience, a non-access token, garbage', async () => {
    const u = await createTestUser();
    const claims = { pr: null, typ: 'access' };
    const none = jwt.sign(claims, '', {
      algorithm: 'none',
      subject: u.id,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const audience = jwt.sign(claims, env.JWT_ACCESS_SECRET, {
      subject: u.id,
      issuer: JWT_ISSUER,
      audience: 'someone-else',
    });
    const refreshTyped = jwt.sign({ pr: null, typ: 'refresh' }, env.JWT_ACCESS_SECRET, {
      subject: u.id,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    for (const token of [none, audience, refreshTyped, 'not.a.token']) {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', `${ACCESS_COOKIE}=${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('error responses never leak stack traces or SQL', async () => {
    const res = await request(app)
      .get(`/api/v1/restaurants/${A.id}/orders`)
      .query({ page: 'abc' })
      .set('Cookie', managerA);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at \w+ \(|prisma|SELECT /i);
  });
});

// ---------- order transitions ----------

const STATUSES = Object.values(OrderStatus) as OrderStatusT[];

describe('order transitions', () => {
  it('roles: chef cooks, waiter serves, owner/manager do any valid step, nobody skips', () => {
    const allowed = (role: RestaurantRole) =>
      STATUSES.flatMap((from) =>
        STATUSES.filter((to) => canTransitionOrder(role, from, to)).map((to) => `${from}>${to}`),
      ).sort();
    const valid = STATUSES.flatMap((f) => ORDER_TRANSITIONS[f].map((t) => `${f}>${t}`)).sort();
    expect(allowed('OWNER')).toEqual(valid);
    expect(allowed('MANAGER')).toEqual(valid);
    expect(allowed('CHEF')).toEqual(['ACCEPTED>PREPARING', 'PREPARING>READY']);
    expect(allowed('WAITER')).toEqual(['READY>SERVED']);
    expect(canTransitionOrder(null, 'PLACED', 'ACCEPTED')).toBe(false);
    expect(valid).toEqual(
      [
        'PLACED>ACCEPTED',
        'PLACED>CANCELLED',
        'ACCEPTED>PREPARING',
        'ACCEPTED>CANCELLED',
        'PREPARING>READY',
        'PREPARING>CANCELLED',
        'READY>SERVED',
        'READY>CANCELLED',
        'SERVED>COMPLETED',
      ].sort(),
    );
  });

  it('the API allows exactly the transitions in the map (every pair, as a manager)', async () => {
    const res = await placeOrder(tableA.qrToken, { items: [{ dishId: dishA, quantity: 1 }] });
    expect(res.status).toBe(201);
    const orderId = res.body.data.id as string;
    const wrong: string[] = [];
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        await prisma.order.update({ where: { id: orderId }, data: { status: from } });
        const r = await request(app)
          .patch(`/api/v1/restaurants/${A.id}/orders/${orderId}/status`)
          .set('Cookie', managerA)
          .send({ status: to, ...(to === 'CANCELLED' ? { reason: 'test matrix' } : {}) });
        const expected = ORDER_TRANSITIONS[from].includes(to) ? 200 : 409;
        if (r.status !== expected) wrong.push(`${from}>${to}: ${r.status}, wanted ${expected}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

// ---------- tenant isolation with real ids ----------

describe("ids from another restaurant (B's manager, B's address, A's ids)", () => {
  it('orders, order items and table sessions of A are 404 through B', async () => {
    const res = await placeOrder(tableA.qrToken, { items: [{ dishId: dishA, quantity: 2 }] });
    const order = res.body.data as { id: string; items: { id: string }[] };
    const viaB = (path: string) => `/api/v1/restaurants/${B.id}${path}`;
    const checks = [
      request(app)
        .get(viaB(`/orders/${order.id}`))
        .set('Cookie', managerB),
      request(app)
        .patch(viaB(`/orders/${order.id}/status`))
        .set('Cookie', managerB)
        .send({ status: 'ACCEPTED' }),
      request(app)
        .patch(viaB(`/orders/${order.id}/waiter`))
        .set('Cookie', managerB)
        .send({ waiterId: null }),
      request(app)
        .patch(viaB(`/order-items/${order.items[0]!.id}/status`))
        .set('Cookie', managerB)
        .send({ status: 'PREPARING' }),
      request(app)
        .post(viaB(`/tables/${tableA.id}/close-session`))
        .set('Cookie', managerB),
      request(app)
        .get(viaB(`/tables/${tableA.id}/qr.svg`))
        .set('Cookie', managerB),
      request(app)
        .patch(viaB(`/dishes/${dishA}`))
        .set('Cookie', managerB)
        .send({ name: 'Renamed dish' }),
    ];
    const statuses = (await Promise.all(checks)).map((r) => r.status);
    expect(statuses).toEqual([404, 404, 404, 404, 404, 404, 404]);
    // Nothing changed in A.
    const fresh = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(fresh.status).toBe('PLACED');
  });

  it("B's lists never include A's rows", async () => {
    const [orders, dishes, tables] = await Promise.all(
      ['/orders', '/dishes', '/tables'].map((p) =>
        request(app).get(`/api/v1/restaurants/${B.id}${p}`).set('Cookie', managerB),
      ),
    );
    const ids = (r: request.Response) => (r.body.data as { id: string }[]).map((x) => x.id);
    expect(ids(orders!).length).toBe(0);
    expect(ids(dishes!)).toEqual([dishB]);
    expect(ids(tables!)).not.toContain(tableA.id);
  });
});

// ---------- public order rules ----------

describe('public order rejection rules', () => {
  it('refuses empty, oversized and malformed orders', async () => {
    const line = { dishId: dishA, quantity: 1 };
    const t = await freshTable();
    const bodies = [
      {},
      { items: [] },
      { items: [{ dishId: dishA, quantity: 0 }] },
      { items: [{ dishId: dishA, quantity: 51 }] },
      { items: [{ dishId: dishA, quantity: 1.5 }] },
      { items: Array.from({ length: 51 }, () => line) },
      { items: [{ ...line, note: 'x'.repeat(201) }] },
      { items: [line], note: 'x'.repeat(301) },
      { items: [line], customerPhone: 'call me' },
    ];
    for (const body of bodies) {
      const res = await placeOrder(t.qrToken, body);
      expect(res.status, JSON.stringify(body).slice(0, 80)).toBe(400);
    }
  });

  it('ignores prices and totals sent by the client', async () => {
    const t = await freshTable();
    const res = await placeOrder(t.qrToken, {
      items: [{ dishId: dishA, quantity: 2, priceInPaise: 1 }],
      totalPaise: 1,
      subtotalPaise: 1,
      status: 'SERVED',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.subtotalPaise).toBe(18000);
    expect(res.body.data.totalPaise).toBeGreaterThanOrEqual(18000);
    expect(res.body.data.status).toBe('PLACED');
  });

  it("refuses another restaurant's dish and unknown tables", async () => {
    const t = await freshTable();
    const foreign = await placeOrder(t.qrToken, { items: [{ dishId: dishB, quantity: 1 }] });
    expect(foreign.status).toBe(409);
    expect(foreign.body.error.code).toBe('DISH_UNAVAILABLE');
    const unknown = await placeOrder('no-such-qr-token', {
      items: [{ dishId: dishA, quantity: 1 }],
    });
    expect(unknown.status).toBe(404);
  });
});
