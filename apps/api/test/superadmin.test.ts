import type { BillDto, OrderDto, PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Prompt 29: the Super Admin can do everything in any restaurant, and it is recorded as the Super Admin. */
const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let sa: string, saId: string, admin: string;
let rid: string, dish: string, table: string, waiterId: string;
const S = (path: string) => `/api/v1/restaurants/${rid}${path}`;
const data = <T>(res: { body: { data: unknown } }) => res.body.data as T;

beforeAll(async () => {
  saId = (await createTestUser({ platformRole: 'SUPER_ADMIN' })).id;
  sa = as(saId, 'SUPER_ADMIN');
  admin = as((await createTestUser({ platformRole: 'ADMIN' })).id, 'ADMIN');
  const r = await createTestRestaurant(saId);
  rid = r.id;
  await prisma.restaurant.update({
    where: { id: rid },
    data: { taxPercent: 5, waiterOrdering: true, kioskOrdering: true },
  });
  const cat = await prisma.menuCategory.create({ data: { restaurantId: rid, name: 'Food' } });
  dish = (
    await prisma.dish.create({
      data: { restaurantId: rid, categoryId: cat.id, name: 'Dosa', priceInPaise: 10000 },
    })
  ).id;
  table = (
    await prisma.table.create({ data: { restaurantId: rid, label: 'T1', qrToken: `qr-${rid}` } })
  ).id;
  const w = await createTestUser({ name: 'W Waiter' });
  await addMember(w.id, rid, 'WAITER');
  waiterId = w.id;
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('Super Admin inside a restaurant', () => {
  it('takes an order, runs it through the kitchen, reassigns it and serves it', async () => {
    const take = await request(app)
      .post(S('/orders'))
      .set('Cookie', sa)
      .send({ tableId: table, items: [{ dishId: dish, quantity: 2 }] });
    expect(take.status).toBe(201);
    const o = data<OrderDto>(take);
    const step = (to: string) =>
      request(app)
        .patch(S(`/orders/${o.id}/status`))
        .set('Cookie', sa)
        .send({ status: to });
    expect((await step('PREPARING')).status).toBe(200);
    const item = o.items[0]!;
    const ready = await request(app)
      .patch(S(`/order-items/${item.id}/status`))
      .set('Cookie', sa)
      .send({ status: 'READY' });
    expect(ready.status).toBe(200);
    const moved = await request(app)
      .patch(S(`/orders/${o.id}/waiter`))
      .set('Cookie', sa)
      .send({ waiterId });
    expect(moved.status).toBe(200);
    expect((await step('SERVED')).status).toBe(200);
  });

  it('bills: creates, discounts, adds an item, pays, voids, and makes a quick bill', async () => {
    const session = await prisma.tableSession.findFirstOrThrow({
      where: { tableId: table, closedAt: null },
    });
    const create = await request(app)
      .post(S('/bills'))
      .set('Cookie', sa)
      .send({ sessionId: session.id });
    expect(create.status).toBe(201);
    const bill = data<BillDto>(create);
    const ok = async (req: request.Test) => expect((await req).status).toBeLessThan(300);
    await ok(
      request(app)
        .put(S(`/bills/${bill.id}/discount`))
        .set('Cookie', sa)
        .send({ percent: 10, reason: 'Regular' }),
    );
    await ok(
      request(app)
        .post(S(`/bills/${bill.id}/items`))
        .set('Cookie', sa)
        .send({ name: 'Water', unitPricePaise: 2000 }),
    );
    await ok(
      request(app)
        .post(S(`/bills/${bill.id}/pay`))
        .set('Cookie', sa)
        .send({ paymentMode: 'UPI' }),
    );
    await ok(
      request(app)
        .post(S(`/bills/${bill.id}/void`))
        .set('Cookie', sa)
        .send({ reason: 'Test void' }),
    );
    const quick = await request(app)
      .post(S('/bills/quick'))
      .set('Cookie', sa)
      .send({
        orderType: 'TAKEAWAY',
        items: [{ dishId: dish, quantity: 1 }],
        customItems: [{ name: 'Bag', unitPricePaise: 500 }],
      });
    expect(quick.status).toBe(201);
  });

  it('manages the menu, tables, staff (owners too) and kiosks', async () => {
    const created = await request(app)
      .post(S('/dishes'))
      .set('Cookie', sa)
      .send({
        categoryId: (await prisma.dish.findUniqueOrThrow({ where: { id: dish } })).categoryId,
        name: 'Idli',
        priceInPaise: 6000,
      });
    expect(created.status).toBe(201);
    const owner = await request(app)
      .post(S('/staff'))
      .set('Cookie', sa)
      .send({ name: 'New Owner', email: `owner-${rid}@test.scanzaa.local`, role: 'OWNER' });
    expect(owner.status).toBe(201);
    expect(
      (await request(app).post(S('/kiosks')).set('Cookie', sa).send({ name: 'Door' })).status,
    ).toBe(201);
    expect((await request(app).get(S('/analytics/summary')).set('Cookie', sa)).status).toBe(200);
  });

  it('every action is recorded as done by the Super Admin', async () => {
    const rows = await prisma.activityLog.findMany({ where: { actorId: saId, restaurantId: rid } });
    const actions = new Set(rows.map((r) => r.action));
    for (const a of [
      'order.create',
      'order.status',
      'orderItem.status',
      'order.reassign',
      'bill.create',
      'bill.discount',
      'bill.pay',
      'bill.void',
      'bill.quick',
      'dish.create',
      'staff.create',
      'kiosk.create',
    ]) {
      expect(actions.has(a), a).toBe(true);
    }
    expect(new Set(rows.map((r) => r.actorRole))).toEqual(new Set(['SUPER_ADMIN']));
  });

  it('an Admin can do the same as an Owner (2026-12-24): take orders, move them, bill', async () => {
    const take = await request(app)
      .post(S('/orders'))
      .set('Cookie', admin)
      .send({ tableId: table, items: [{ dishId: dish, quantity: 1 }] });
    expect(take.status).toBe(201);
    const id = (take.body.data as OrderDto).id;
    const step = await request(app)
      .patch(S(`/orders/${id}/status`))
      .set('Cookie', admin)
      .send({ status: 'PREPARING' });
    expect(step.status).toBe(200);
    expect((await request(app).get(S('/bills/waiting')).set('Cookie', admin)).status).toBe(200);
    const quick = await request(app)
      .post(S('/bills/quick'))
      .set('Cookie', admin)
      .send({ orderType: 'TAKEAWAY', items: [{ dishId: dish, quantity: 1 }] });
    expect(quick.status).toBe(201);
  });
});
