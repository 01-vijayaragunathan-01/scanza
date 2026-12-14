import type { OrderingChannels, PlatformRole } from '@scanzaa/shared';
import { nanoid } from 'nanoid';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { dateOnly, istDateString } from '../src/utils/time';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

// Each public request gets its own client IP (trust proxy = loopback), so the per-IP limit isn't hit by accident.
let ipCounter = 1;
const nextIp = () => `10.9.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

let adminId: string, admin: string;
let R: { id: string; slug: string };
let owner: string, manager: string, waiter: string, chef: string, managerB: string;
let waiterId: string;
let paneer: string,
  lassi: string,
  soldOut: string,
  deleted: string,
  hiddenCat: string,
  foreignDish: string;
let bId: string;

const P = '/api/v1/public';
const S = (path: string, rid = R.id) => `/api/v1/restaurants/${rid}${path}`;

async function member(rid: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF' | 'CASHIER') {
  const u = await createTestUser({ name: `T ${role}` });
  await addMember(u.id, rid, role);
  return { id: u.id, c: cookie(u.id) };
}
async function table(rid: string, label: string, isActive = true) {
  return prisma.table.create({ data: { restaurantId: rid, label, qrToken: nanoid(12), isActive } });
}
async function restaurant(channels: Partial<OrderingChannels> = {}) {
  const r = await createTestRestaurant(adminId);
  if (Object.keys(channels).length > 0)
    await prisma.restaurant.update({ where: { id: r.id }, data: channels });
  const cat = await prisma.menuCategory.create({ data: { restaurantId: r.id, name: 'Food' } });
  const dish = await prisma.dish.create({
    data: { restaurantId: r.id, categoryId: cat.id, name: 'Dosa', priceInPaise: 9000 },
  });
  return { ...r, dishId: dish.id };
}
const order = (token: string, body: Record<string, unknown>, ip = nextIp()) =>
  request(app).post(`${P}/tables/${token}/orders`).set('X-Forwarded-For', ip).send(body);
const setStatus = (c: string, id: string, status: string, reason?: string) =>
  request(app)
    .patch(S(`/orders/${id}/status`))
    .set('Cookie', c)
    .send({ status, ...(reason ? { reason } : {}) });
const setItem = (c: string, id: string, status: string, rid = R.id) =>
  request(app)
    .patch(S(`/order-items/${id}/status`, rid))
    .set('Cookie', c)
    .send({ status });

beforeAll(async () => {
  adminId = (await createTestUser({ platformRole: 'ADMIN' })).id;
  admin = cookie(adminId, 'ADMIN');
  R = await createTestRestaurant(adminId);
  const B = await createTestRestaurant(adminId);
  bId = B.id;
  owner = (await member(R.id, 'OWNER')).c;
  manager = (await member(R.id, 'MANAGER')).c;
  const w = await member(R.id, 'WAITER');
  waiter = w.c;
  waiterId = w.id;
  chef = (await member(R.id, 'CHEF')).c;
  managerB = (await member(B.id, 'MANAGER')).c;

  const cat = await prisma.menuCategory.create({ data: { restaurantId: R.id, name: 'Mains' } });
  const off = await prisma.menuCategory.create({
    data: { restaurantId: R.id, name: 'Off', isActive: false },
  });
  const mk = (
    name: string,
    price: number,
    extra: Record<string, unknown> = {},
    categoryId = cat.id,
  ) =>
    prisma.dish
      .create({ data: { restaurantId: R.id, categoryId, name, priceInPaise: price, ...extra } })
      .then((d) => d.id);
  paneer = await mk('Paneer Tikka', 24900);
  lassi = await mk('Lassi', 10000);
  soldOut = await mk('Sold out', 5000, { isAvailable: false });
  deleted = await mk('Deleted', 5000, { deletedAt: new Date() });
  hiddenCat = await mk('In hidden category', 5000, {}, off.id);
  const bCat = await prisma.menuCategory.create({ data: { restaurantId: B.id, name: 'B' } });
  foreignDish = (
    await prisma.dish.create({
      data: { restaurantId: B.id, categoryId: bCat.id, name: 'B dish', priceInPaise: 1 },
    })
  ).id;
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('public orders', () => {
  it('prices server-side, adds tax, numbers orders and groups them in the table session', async () => {
    const t = await table(R.id, 'T1');
    const scan = await request(app).get(`${P}/tables/${t.qrToken}`);
    const res = await order(t.qrToken, {
      items: [
        { dishId: paneer, quantity: 2, note: 'less spicy', pricePaise: 1 },
        { dishId: lassi, quantity: 1 },
      ],
      customerName: 'Asha',
      customerPhone: '+91 90000 00000',
      totalPaise: 1,
    });
    expect(res.status).toBe(201);
    const o = res.body.data;
    expect(o).toMatchObject({
      status: 'PLACED',
      subtotalPaise: 59800,
      taxPaise: 2990, // 5% default
      totalPaise: 62790,
      customerName: 'Asha',
      sessionId: scan.body.data.openSessionId,
      table: { id: t.id, label: 'T1' },
      orderDate: istDateString(),
    });
    expect(o.customerPhone).toBeUndefined();
    expect(o.waiter).toBeUndefined();
    expect(o.items).toEqual([
      expect.objectContaining({
        name: 'Paneer Tikka',
        pricePaise: 24900,
        quantity: 2,
        note: 'less spicy',
        status: 'PENDING',
        lineTotalPaise: 49800,
      }),
      expect.objectContaining({
        name: 'Lassi',
        pricePaise: 10000,
        quantity: 1,
        note: null,
        lineTotalPaise: 10000,
      }),
    ]);
    const again = await order(t.qrToken, { items: [{ dishId: lassi, quantity: 1 }] });
    expect(again.body.data.orderNumber).toBe(o.orderNumber + 1);
    expect(again.body.data.sessionId).toBe(o.sessionId);
    // Phone is stored for staff.
    const staffView = await request(app)
      .get(S(`/orders/${o.id}`))
      .set('Cookie', manager);
    expect(staffView.body.data).toMatchObject({
      customerPhone: '+91 90000 00000',
      source: 'CUSTOMER_QR',
      waiter: null,
    });
  });

  it('rejects unavailable, deleted, hidden and foreign dishes', async () => {
    const t = await table(R.id, 'T-bad');
    for (const dishId of [soldOut, deleted, hiddenCat, foreignDish, 'nope']) {
      const res = await order(t.qrToken, {
        items: [
          { dishId: paneer, quantity: 1 },
          { dishId, quantity: 1 },
        ],
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('DISH_UNAVAILABLE');
      expect(res.body.error.details.dishIds).toEqual([dishId]);
    }
    expect((await order(t.qrToken, { items: [] })).status).toBe(400);
    expect((await order(t.qrToken, { items: [{ dishId: paneer, quantity: 0 }] })).status).toBe(400);
    expect(await prisma.order.count({ where: { session: { tableId: t.id } } })).toBe(0);
  });

  it('respects ordering mode, table and restaurant state', async () => {
    const w = await restaurant({ qrOrdering: false });
    const wt = await table(w.id, 'W1');
    const disabledMode = await order(wt.qrToken, { items: [{ dishId: w.dishId, quantity: 1 }] });
    expect(disabledMode.status).toBe(403);
    expect(disabledMode.body.error.code).toBe('ORDERING_DISABLED');

    const off = await table(R.id, 'Off-table', false);
    const offRes = await order(off.qrToken, { items: [{ dishId: paneer, quantity: 1 }] });
    expect(offRes.body.error.code).toBe('TABLE_UNAVAILABLE');

    const d = await restaurant();
    const dt = await table(d.id, 'D1');
    await prisma.restaurant.update({ where: { id: d.id }, data: { status: 'DRAFT' } });
    const draft = await order(dt.qrToken, { items: [{ dishId: d.dishId, quantity: 1 }] });
    expect(draft.body.error.code).toBe('RESTAURANT_NOT_PUBLISHED');
    expect((await order('AAAAAAAAAAAA', { items: [{ dishId: paneer, quantity: 1 }] })).status).toBe(
      404,
    );
  });

  it('daily numbers restart each IST day and stay unique under concurrency', async () => {
    const r = await restaurant();
    const t = await table(r.id, 'C1');
    // Yesterday's order #7 must not affect today's numbering.
    const session = await prisma.tableSession.create({
      data: { restaurantId: r.id, tableId: t.id, closedAt: new Date() },
    });
    await prisma.order.create({
      data: {
        restaurantId: r.id,
        sessionId: session.id,
        orderDate: dateOnly(istDateString(new Date(Date.now() - 86_400_000))),
        orderNumber: 7,
        source: 'CUSTOMER_QR',
        subtotalPaise: 0,
        taxPaise: 0,
        totalPaise: 0,
      },
    });
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        order(t.qrToken, { items: [{ dishId: r.dishId, quantity: 1 }] }),
      ),
    );
    expect(results.map((x) => x.status)).toEqual(Array(6).fill(201));
    expect(results.map((x) => x.body.data.orderNumber).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(new Set(results.map((x) => x.body.data.sessionId)).size).toBe(1);
  });

  it('rate limits: 10/min per IP and 10/min per table QR', async () => {
    const t = await table(R.id, 'RL1');
    const ip = nextIp();
    // Invalid bodies still count (the limiter runs before validation), which keeps this test fast.
    for (let i = 0; i < 10; i++)
      expect((await order(t.qrToken, { items: [] }, ip)).status).toBe(400);
    expect((await order(t.qrToken, { items: [] }, ip)).status).toBe(429);

    const t2 = await table(R.id, 'RL2');
    for (let i = 0; i < 10; i++) expect((await order(t2.qrToken, { items: [] })).status).toBe(400);
    const limited = await order(t2.qrToken, { items: [] });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('staff orders (waiter mode)', () => {
  it('waiter takes an order: ACCEPTED, source WAITER, waiterId set, logged', async () => {
    const t = await table(R.id, 'W-T1');
    const res = await request(app)
      .post(S('/orders'))
      .set('Cookie', waiter)
      .send({ tableId: t.id, items: [{ dishId: paneer, quantity: 1 }] });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'ACCEPTED',
      source: 'WAITER',
      waiter: { id: waiterId },
      totalPaise: 26145,
    });
    expect(
      await prisma.activityLog.count({
        where: { action: 'order.create', entityId: res.body.data.id },
      }),
    ).toBe(1);
  });

  it('who may take orders, and where', async () => {
    const t = await table(R.id, 'W-T2');
    const body = { tableId: t.id, items: [{ dishId: paneer, quantity: 1 }] };
    expect((await request(app).post(S('/orders')).set('Cookie', chef).send(body)).status).toBe(403);
    expect((await request(app).post(S('/orders')).set('Cookie', admin).send(body)).status).toBe(
      403,
    );
    const bTable = await table(bId, 'B-T');
    expect(
      (
        await request(app)
          .post(S('/orders'))
          .set('Cookie', waiter)
          .send({ ...body, tableId: bTable.id })
      ).status,
    ).toBe(404);

    const c = await restaurant({ waiterOrdering: false });
    const ct = await table(c.id, 'C1');
    const cw = await member(c.id, 'WAITER');
    const res = await request(app)
      .post(S('/orders', c.id))
      .set('Cookie', cw.c)
      .send({ tableId: ct.id, items: [{ dishId: c.dishId, quantity: 1 }] });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORDERING_DISABLED');
  });
});

describe('order lifecycle', () => {
  async function newOrder(
    label: string,
    items = [
      { dishId: paneer, quantity: 1 },
      { dishId: lassi, quantity: 2 },
    ],
  ) {
    const t = await table(R.id, label);
    const res = await order(t.qrToken, { items });
    expect(res.status).toBe(201);
    return {
      table: t,
      order: res.body.data as { id: string; items: { id: string }[]; sessionId: string },
    };
  }

  it('follows the transition map and role rules', async () => {
    const { order: o } = await newOrder('L1');
    expect((await setStatus(chef, o.id, 'ACCEPTED')).status).toBe(403);
    expect((await setStatus(waiter, o.id, 'ACCEPTED')).status).toBe(403);
    expect((await setStatus(admin, o.id, 'ACCEPTED')).status).toBe(403);
    expect((await setStatus(manager, o.id, 'READY')).status).toBe(409);
    expect((await setStatus(manager, o.id, 'ACCEPTED')).status).toBe(200);
    expect((await setStatus(chef, o.id, 'PREPARING')).status).toBe(200);
    const ready = await setStatus(chef, o.id, 'READY');
    expect(ready.status).toBe(200);
    expect(ready.body.data.items.every((i: { status: string }) => i.status === 'READY')).toBe(true);
    expect((await setStatus(chef, o.id, 'SERVED')).status).toBe(403);
    const served = await setStatus(waiter, o.id, 'SERVED');
    expect(served.status).toBe(200);
    expect(served.body.data.servedBy.id).toBe(waiterId);
    expect(served.body.data.servedAt).not.toBeNull();
    expect((await setStatus(owner, o.id, 'CANCELLED', 'too late')).status).toBe(409);
    expect(
      await prisma.activityLog.count({ where: { action: 'order.status', entityId: o.id } }),
    ).toBe(4);
  });

  it('cancelling needs a reason and is final', async () => {
    const { order: o } = await newOrder('L2');
    expect((await setStatus(owner, o.id, 'CANCELLED')).status).toBe(400);
    const res = await setStatus(owner, o.id, 'CANCELLED', 'Customer left');
    expect(res.body.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Customer left' });
    expect((await setStatus(owner, o.id, 'ACCEPTED')).status).toBe(409);
  });

  it('managers reassign active orders to an active waiter of the restaurant', async () => {
    const { order: o } = await newOrder('L9');
    const assign = (c: string, waiter: string | null, id = o.id) =>
      request(app)
        .patch(S(`/orders/${id}/waiter`))
        .set('Cookie', c)
        .send({ waiterId: waiter });
    expect((await assign(waiter, waiterId)).status).toBe(403);
    expect((await assign(chef, waiterId)).status).toBe(403);
    expect((await assign(admin, waiterId)).status).toBe(403);
    expect((await assign(managerB, waiterId)).status).toBe(403);

    const res = await assign(manager, waiterId);
    expect(res.status).toBe(200);
    expect(res.body.data.waiter.id).toBe(waiterId);
    // Not a waiter here / deactivated / unknown → 422
    const otherWaiter = await createTestUser({ name: 'B waiter' });
    await addMember(otherWaiter.id, bId, 'WAITER');
    expect((await assign(manager, otherWaiter.id)).body.error.code).toBe('INVALID_WAITER');
    const gone = await member(R.id, 'WAITER');
    await prisma.restaurantMember.updateMany({
      where: { userId: gone.id, restaurantId: R.id },
      data: { isActive: false },
    });
    expect((await assign(owner, gone.id)).status).toBe(422);
    expect((await assign(owner, 'nope')).status).toBe(422);
    // Unassign; same value again is a no-op (no extra log)
    expect((await assign(owner, null)).body.data.waiter).toBeNull();
    expect((await assign(owner, null)).status).toBe(200);
    expect(
      await prisma.activityLog.count({ where: { action: 'order.reassign', entityId: o.id } }),
    ).toBe(2);
    // Finished orders keep their waiter
    await setStatus(owner, o.id, 'CANCELLED', 'Changed mind');
    expect((await assign(owner, waiterId)).status).toBe(409);
  });

  it('two simultaneous updates: one wins, one gets 409', async () => {
    const { order: o } = await newOrder('L3');
    const [a, b] = await Promise.all([
      setStatus(manager, o.id, 'ACCEPTED'),
      setStatus(owner, o.id, 'ACCEPTED'),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });

  it('kitchen item statuses drive the order to PREPARING and then READY', async () => {
    const { order: o } = await newOrder('L4');
    const [i1, i2] = o.items as [{ id: string }, { id: string }];
    expect((await setItem(chef, i1.id, 'PREPARING')).status).toBe(409); // order not accepted yet
    await setStatus(manager, o.id, 'ACCEPTED');
    expect((await setItem(waiter, i1.id, 'PREPARING')).status).toBe(403);
    const r1 = await setItem(chef, i1.id, 'PREPARING');
    expect(r1.status).toBe(200);
    expect(r1.body.data.status).toBe('PREPARING');
    expect((await setItem(chef, i1.id, 'PREPARING')).status).toBe(409);
    expect((await setItem(chef, i1.id, 'READY')).body.data.status).toBe('PREPARING');
    const r3 = await setItem(chef, i2.id, 'READY');
    expect(r3.body.data.status).toBe('READY');
    expect(r3.body.data.items.map((i: { status: string }) => i.status)).toEqual(['READY', 'READY']);
    expect((await setItem(chef, i2.id, 'PREPARING')).status).toBe(409);
    expect((await setItem(managerB, i2.id, 'READY', bId)).status).toBe(404);
  });

  it('close-session: refuses in-progress orders, completes served ones, returns the bill', async () => {
    const { table: t, order: o1 } = await newOrder('L5', [{ dishId: paneer, quantity: 1 }]);
    const o2 = (await order(t.qrToken, { items: [{ dishId: lassi, quantity: 1 }] })).body.data;
    const o3 = (await order(t.qrToken, { items: [{ dishId: lassi, quantity: 3 }] })).body.data;
    const close = () =>
      request(app)
        .post(S(`/tables/${t.id}/close-session`))
        .set('Cookie', waiter);

    const blocked = await close();
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details.orders).toHaveLength(3);

    for (const id of [o1.id, o2.id]) {
      await setStatus(manager, id, 'ACCEPTED');
      await setStatus(chef, id, 'PREPARING');
      await setStatus(chef, id, 'READY');
      await setStatus(waiter, id, 'SERVED');
    }
    await setStatus(manager, o3.id, 'CANCELLED', 'Wrong table');
    expect(
      (
        await request(app)
          .post(S(`/tables/${t.id}/close-session`))
          .set('Cookie', chef)
      ).status,
    ).toBe(403);

    const bill = await close();
    expect(bill.status).toBe(200);
    expect(bill.body.data).toMatchObject({
      sessionId: o1.sessionId,
      table: { id: t.id, label: 'L5' },
      cancelledCount: 1,
      totals: { subtotalPaise: 34900, taxPaise: 1245 + 500, totalPaise: 34900 + 1745 },
    });
    expect(bill.body.data.orders.map((o: { status: string }) => o.status)).toEqual([
      'COMPLETED',
      'COMPLETED',
    ]);
    expect((await close()).status).toBe(409);
    expect(
      await prisma.activityLog.count({
        where: { action: 'session.close', entityId: o1.sessionId },
      }),
    ).toBe(1);

    // The next guest gets a fresh session.
    const scan = await request(app).get(`${P}/tables/${t.qrToken}`);
    expect(scan.body.data.openSessionId).not.toBe(o1.sessionId);
  });
});

describe('orders without a table (Prompt 22)', () => {
  it('kiosk / takeaway orders list, filter, move through the kitchen and count in analytics', async () => {
    const k = await restaurant();
    const kOwner = (await member(k.id, 'OWNER')).c;
    const kChef = (await member(k.id, 'CHEF')).c;
    // No endpoint creates them yet (counter: Prompt 25, kiosk: Prompt 26), so insert one as the service would.
    const kiosk = await prisma.order.create({
      data: {
        restaurantId: k.id,
        sessionId: null,
        orderDate: dateOnly(istDateString()),
        orderNumber: 1,
        status: 'PLACED',
        source: 'KIOSK',
        orderType: 'TAKEAWAY',
        subtotalPaise: 9000,
        taxPaise: 450,
        totalPaise: 9450,
        items: {
          create: [{ dishId: k.dishId, nameSnapshot: 'Dosa', pricePaise: 9000, quantity: 1 }],
        },
      },
      include: { items: true },
    });

    const list = await request(app).get(S('/orders', k.id)).set('Cookie', kOwner);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({
      id: kiosk.id,
      source: 'KIOSK',
      orderType: 'TAKEAWAY',
      sessionId: null,
      table: null,
    });
    const byType = (q: Record<string, string>) =>
      request(app).get(S('/orders', k.id)).query(q).set('Cookie', kOwner);
    expect((await byType({ orderType: 'TAKEAWAY' })).body.data).toHaveLength(1);
    expect((await byType({ orderType: 'DINE_IN' })).body.data).toHaveLength(0);
    expect((await byType({ source: 'KIOSK' })).body.data).toHaveLength(1);
    expect((await byType({ source: 'COUNTER' })).body.data).toHaveLength(0);

    // Through the kitchen like any other order.
    const move = (c: string, status: string) =>
      request(app)
        .patch(S(`/orders/${kiosk.id}/status`, k.id))
        .set('Cookie', c)
        .send({ status });
    expect((await move(kOwner, 'ACCEPTED')).status).toBe(200);
    const item = await request(app)
      .patch(S(`/order-items/${kiosk.items[0]!.id}/status`, k.id))
      .set('Cookie', kChef)
      .send({ status: 'READY' });
    expect(item.status).toBe(200);
    const ready = await request(app)
      .get(S(`/orders/${kiosk.id}`, k.id))
      .set('Cookie', kOwner);
    expect(ready.body.data).toMatchObject({ status: 'READY', table: null });

    const stats = await request(app).get(S('/analytics/summary', k.id)).set('Cookie', kOwner);
    expect(stats.status).toBe(200);
    expect(stats.body.data).toMatchObject({ orders: 1, revenuePaise: 9450 });
  });
});

describe('cashier (Prompt 21)', () => {
  it('sees live orders but cannot take, move or cancel them, nor edit the menu', async () => {
    const cashier = (await member(R.id, 'CASHIER')).c;
    const t = await table(R.id, 'Cash-1');
    const placed = (await order(t.qrToken, { items: [{ dishId: lassi, quantity: 1 }] })).body.data;

    const list = await request(app)
      .get(S('/orders'))
      .query({ tableId: t.id })
      .set('Cookie', cashier);
    expect(list.status).toBe(200);
    expect(list.body.data.map((o: { id: string }) => o.id)).toEqual([placed.id]);

    const take = await request(app)
      .post(S('/orders'))
      .set('Cookie', cashier)
      .send({ tableId: t.id, items: [{ dishId: lassi, quantity: 1 }] });
    expect(take.status).toBe(403);
    expect((await setStatus(cashier, placed.id, 'ACCEPTED')).status).toBe(403);
    expect((await setStatus(cashier, placed.id, 'CANCELLED', 'test')).status).toBe(403);
    const menu = await request(app)
      .post(S('/categories'))
      .set('Cookie', cashier)
      .send({ name: 'Nope' });
    expect(menu.status).toBe(403);
  });

  it('a manager can add a cashier to the team', async () => {
    const email = `cashier-${Date.now()}@test.scanzaa.local`;
    const res = await request(app)
      .post(S('/staff'))
      .set('Cookie', manager)
      .send({ name: 'Counter Person', email, role: 'CASHIER' });
    expect(res.status).toBe(201);
    expect(res.body.data.member).toMatchObject({ email, role: 'CASHIER', isActive: true });
  });
});

describe('order lists and tracking', () => {
  it('staff lists with filters; strangers are refused', async () => {
    const t = await table(R.id, 'F1');
    const placed = (await order(t.qrToken, { items: [{ dishId: lassi, quantity: 1 }] })).body.data;
    const byTable = await request(app)
      .get(S('/orders'))
      .query({ tableId: t.id })
      .set('Cookie', waiter);
    expect(byTable.status).toBe(200);
    expect(byTable.body.data.map((o: { id: string }) => o.id)).toEqual([placed.id]);
    const active = await request(app)
      .get(S('/orders'))
      .query({ active: 'true', limit: 100 })
      .set('Cookie', chef);
    expect(
      active.body.data.every((o: { status: string }) =>
        ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status),
      ),
    ).toBe(true);
    const today = await request(app)
      .get(S('/orders'))
      .query({ date: istDateString(), source: 'WAITER' })
      .set('Cookie', manager);
    expect(today.body.data.length).toBeGreaterThanOrEqual(1);
    expect(today.body.data.every((o: { source: string }) => o.source === 'WAITER')).toBe(true);
    const none = await request(app)
      .get(S('/orders'))
      .query({ active: 'true', status: 'COMPLETED' })
      .set('Cookie', manager);
    expect(none.body.meta.total).toBe(0);
    expect((await request(app).get(S('/orders')).set('Cookie', managerB)).status).toBe(403);
    expect(
      (
        await request(app)
          .get(S(`/orders/${placed.id}`, bId))
          .set('Cookie', managerB)
      ).status,
    ).toBe(404);
    expect(
      (await request(app).get(S('/orders')).query({ date: '7/12/2026' }).set('Cookie', manager))
        .status,
    ).toBe(400);
  });

  it('customers track their session with the table token', async () => {
    const t = await table(R.id, 'Track');
    const o = (
      await order(t.qrToken, {
        items: [{ dishId: paneer, quantity: 1 }],
        customerPhone: '+91 91111 11111',
      })
    ).body.data;
    const track = (token = t.qrToken) =>
      request(app).get(`${P}/sessions/${o.sessionId}/orders`).query({ qrToken: token });
    const res = await track();
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toMatchObject({
      isOpen: true,
      table: { label: 'Track' },
      totals: { totalPaise: 26145 },
    });
    expect(res.body.data.orders[0].customerPhone).toBeUndefined();
    expect((await track('BBBBBBBBBBBB')).status).toBe(404);

    // Closed bills stay visible for 2 hours.
    await prisma.order.update({
      where: { id: o.id },
      data: { status: 'CANCELLED', cancelReason: 'test' },
    });
    await request(app)
      .post(S(`/tables/${t.id}/close-session`))
      .set('Cookie', manager);
    expect((await track()).body.data.isOpen).toBe(false);
    await prisma.tableSession.update({
      where: { id: o.sessionId },
      data: { closedAt: new Date(Date.now() - 3 * 3600_000) },
    });
    expect((await track()).status).toBe(404);
  });

  it('a Super Admin can still hard-delete a restaurant that has orders', async () => {
    const sa = cookie((await createTestUser({ platformRole: 'SUPER_ADMIN' })).id, 'SUPER_ADMIN');
    const r = await restaurant();
    const t = await table(r.id, 'H1');
    expect((await order(t.qrToken, { items: [{ dishId: r.dishId, quantity: 2 }] })).status).toBe(
      201,
    );
    const res = await request(app)
      .delete(`/api/v1/restaurants/${r.id}`)
      .query({ hard: 'true', confirm: r.slug })
      .set('Cookie', sa);
    expect(res.status).toBe(200);
    expect(await prisma.order.count({ where: { restaurantId: r.id } })).toBe(0);
    expect(await prisma.dish.count({ where: { restaurantId: r.id } })).toBe(0);
  });

  it('call waiter: once a minute per table', async () => {
    const t = await table(R.id, 'Call');
    const res = await request(app).post(`${P}/tables/${t.qrToken}/call-waiter`);
    expect(res.status).toBe(202);
    expect(res.body.data.tableLabel).toBe('Call');
    expect((await request(app).post(`${P}/tables/${t.qrToken}/call-waiter`)).status).toBe(429);
  });
});
