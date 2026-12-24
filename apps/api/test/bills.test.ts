import type { BillDto, PlatformRole } from '@scanzaa/shared';
import { nanoid } from 'nanoid';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { dateOnly, istDateString } from '../src/utils/time';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Billing core (SCANZAA.md Prompt 24). */
const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let ipCounter = 1;
const nextIp = () => `10.8.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

let adminId: string, admin: string;
let R: { id: string };
let owner: string, manager: string, cashier: string, waiter: string, chef: string;
let ownerId: string;
let outsider: string; // owner of another restaurant
let otherId: string;
let dosa: string, lassi: string;

const U = (path = '', rid = R.id) => `/api/v1/restaurants/${rid}/bills${path}`;

async function member(rid: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF' | 'CASHIER') {
  const u = await createTestUser({ name: `Bill ${role}` });
  await addMember(u.id, rid, role);
  return { id: u.id, c: cookie(u.id) };
}

/** A restaurant with a menu (Dosa ₹90, Lassi ₹100) and a given GST setup. */
async function restaurant(taxPercent = 5, pricesIncludeTax = false) {
  const r = await createTestRestaurant(adminId);
  await prisma.restaurant.update({ where: { id: r.id }, data: { taxPercent } });
  if (pricesIncludeTax) {
    await prisma.restaurantBilling.create({ data: { restaurantId: r.id, pricesIncludeTax } });
  }
  const cat = await prisma.menuCategory.create({ data: { restaurantId: r.id, name: 'Food' } });
  const d = await prisma.dish.create({
    data: { restaurantId: r.id, categoryId: cat.id, name: 'Dosa', priceInPaise: 9000 },
  });
  const l = await prisma.dish.create({
    data: { restaurantId: r.id, categoryId: cat.id, name: 'Lassi', priceInPaise: 10000 },
  });
  return { ...r, dosa: d.id, lassi: l.id };
}

let orderNo = 1;
/** An order straight in the database: lines are [dishId, unitPaise, quantity]. */
async function makeOrder(
  rid: string,
  lines: [string, number, number][],
  opts: {
    sessionId?: string | null;
    status?: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'SERVED' | 'COMPLETED' | 'CANCELLED';
    source?: 'CUSTOMER_QR' | 'WAITER' | 'KIOSK' | 'COUNTER';
    orderType?: 'DINE_IN' | 'TAKEAWAY';
    taxPercent?: number;
    waiterId?: string | null;
  } = {},
) {
  const subtotal = lines.reduce((n, [, p, q]) => n + p * q, 0);
  const tax = Math.round((subtotal * (opts.taxPercent ?? 5)) / 100);
  const names = new Map(
    (await prisma.dish.findMany({ where: { id: { in: lines.map((l) => l[0]) } } })).map((d) => [
      d.id,
      d.name,
    ]),
  );
  return prisma.order.create({
    data: {
      restaurantId: rid,
      sessionId: opts.sessionId ?? null,
      orderDate: dateOnly(istDateString()),
      orderNumber: orderNo++,
      status: opts.status ?? 'SERVED',
      source: opts.source ?? 'CUSTOMER_QR',
      orderType: opts.orderType ?? 'DINE_IN',
      waiterId: opts.waiterId ?? null,
      subtotalPaise: subtotal,
      taxPaise: tax,
      totalPaise: subtotal + tax,
      items: {
        create: lines.map(([dishId, pricePaise, quantity]) => ({
          dishId,
          nameSnapshot: names.get(dishId)!,
          pricePaise,
          quantity,
        })),
      },
    },
  });
}
async function tableWithSession(rid: string, label: string) {
  const t = await prisma.table.create({
    data: { restaurantId: rid, label, qrToken: nanoid(12) },
  });
  const s = await prisma.tableSession.create({ data: { restaurantId: rid, tableId: t.id } });
  return { table: t, sessionId: s.id };
}
const bill = (c: string, body: Record<string, unknown>, rid = R.id) =>
  request(app).post(U('', rid)).set('Cookie', c).send(body);
const get = (c: string, id: string, rid = R.id) =>
  request(app)
    .get(U(`/${id}`, rid))
    .set('Cookie', c);
const data = (res: { body: { data: unknown } }) => res.body.data as BillDto;

beforeAll(async () => {
  adminId = (await createTestUser({ platformRole: 'ADMIN' })).id;
  // Billing is for the restaurant and the Scanzaa admins (2026-12-24); a Sales Executive is still refused.
  admin = cookie((await createTestUser({ platformRole: 'SALES_EXECUTIVE' })).id, 'SALES_EXECUTIVE');
  const r = await restaurant();
  R = r;
  dosa = r.dosa;
  lassi = r.lassi;
  const o = await member(R.id, 'OWNER');
  owner = o.c;
  ownerId = o.id;
  manager = (await member(R.id, 'MANAGER')).c;
  cashier = (await member(R.id, 'CASHIER')).c;
  waiter = (await member(R.id, 'WAITER')).c;
  chef = (await member(R.id, 'CHEF')).c;
  const other = await restaurant();
  otherId = other.id;
  outsider = (await member(other.id, 'OWNER')).c;
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('who may bill', () => {
  it('owner, manager and cashier bill; waiter, chef, outsiders and sales executives do not', async () => {
    const { sessionId } = await tableWithSession(R.id, 'P1');
    await makeOrder(R.id, [[dosa, 9000, 2]], { sessionId });
    for (const c of [waiter, chef, outsider, admin]) {
      expect((await bill(c, { sessionId })).status).toBe(403);
      expect((await request(app).get(U('/waiting')).set('Cookie', c)).status).toBe(403);
      expect((await request(app).get(U()).set('Cookie', c)).status).toBe(403);
    }
    expect((await request(app).get(U('/waiting'))).status).toBe(401);
    const res = await bill(cashier, { sessionId });
    expect(res.status).toBe(201);
    for (const c of [owner, manager, cashier]) {
      expect((await get(c, data(res).id)).status).toBe(200);
    }
  });

  it('only owner and manager discount, add custom items and void; the cashier cannot', async () => {
    const { sessionId } = await tableWithSession(R.id, 'P2');
    await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId });
    const b = data(await bill(cashier, { sessionId }));
    const item = { name: 'Water', quantity: 1, unitPricePaise: 2000 };
    const disc = { percent: 10, reason: 'Regular guest' };
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/items`))
          .set('Cookie', cashier)
          .send(item)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .put(U(`/${b.id}/discount`))
          .set('Cookie', cashier)
          .send(disc)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/void`))
          .set('Cookie', cashier)
          .send({ reason: 'Mistake' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/items`))
          .set('Cookie', manager)
          .send(item)
      ).status,
    ).toBe(201);
    expect(
      (
        await request(app)
          .put(U(`/${b.id}/discount`))
          .set('Cookie', owner)
          .send(disc)
      ).status,
    ).toBe(200);
    // Print and pay are the cashier's job.
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/print`))
          .set('Cookie', cashier)
      ).status,
    ).toBe(200);
  });

  it("another restaurant's bills do not exist for you", async () => {
    const { sessionId } = await tableWithSession(R.id, 'P3');
    await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId });
    const b = data(await bill(owner, { sessionId }));
    expect((await get(outsider, b.id)).status).toBe(403);
    expect((await get(outsider, b.id, otherId)).status).toBe(404); // the id exists, but not in that restaurant
  });
});

describe('creating a bill', () => {
  it('bills the whole session: aggregates lines, skips cancelled orders, GST and rounding', async () => {
    const { sessionId } = await tableWithSession(R.id, 'T4');
    await makeOrder(R.id, [[dosa, 9000, 2]], { sessionId });
    await makeOrder(
      R.id,
      [
        [dosa, 9000, 1],
        [lassi, 10000, 1],
      ],
      { sessionId },
    );
    await makeOrder(R.id, [[lassi, 10000, 5]], { sessionId, status: 'CANCELLED' });
    const res = await bill(cashier, { sessionId });
    expect(res.status).toBe(201);
    const b = data(res);
    expect(b.lines.map((l) => [l.name, l.quantity, l.amountPaise])).toEqual([
      ['Dosa', 3, 27000],
      ['Lassi', 1, 10000],
    ]);
    // ₹370 + 5 % GST (9.25 + 9.25) = 388.50 → ₹389 (round off +0.50)
    expect(b).toMatchObject({
      status: 'OPEN',
      placeLabel: 'T4',
      isTable: true,
      orderType: 'DINE_IN',
      subtotalPaise: 37000,
      discount: null,
      cgstPaise: 925,
      sgstPaise: 925,
      taxPaise: 1850,
      roundOffPaise: 50,
      totalPaise: 38900,
      totalInWords: 'Rupees Three Hundred Eighty-Nine Only',
      taxPercent: 5,
      pricesIncludeTax: false,
      printedCount: 0,
    });
    expect(b.number).toMatch(/^\d{4}-\d{2}\/\d{5}$/);
    expect(b.header.name).toMatch(/^Test /);
  });

  it('is idempotent per table; nothing to bill and bad targets are refused', async () => {
    const { sessionId } = await tableWithSession(R.id, 'I1');
    expect((await bill(cashier, { sessionId })).status).toBe(409); // no orders yet
    await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId });
    const a = await bill(cashier, { sessionId });
    const b = await bill(manager, { sessionId });
    expect(a.status).toBe(201);
    expect(data(b).id).toBe(data(a).id);
    expect(await prisma.bill.count({ where: { sessionId } })).toBe(1);

    expect((await bill(cashier, {})).status).toBe(400);
    expect((await bill(cashier, { sessionId, orderId: 'x' })).status).toBe(400);
    expect((await bill(cashier, { sessionId: 'nope' })).status).toBe(404);
    const dineIn = await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId });
    expect((await bill(cashier, { orderId: dineIn.id })).status).toBe(400); // belongs to a table
    const cancelled = await makeOrder(R.id, [[dosa, 9000, 1]], {
      status: 'CANCELLED',
      source: 'KIOSK',
    });
    expect((await bill(cashier, { orderId: cancelled.id })).status).toBe(409);
  });

  it('bills an order without a table: kiosk takeaway', async () => {
    const o = await makeOrder(R.id, [[lassi, 10000, 2]], {
      source: 'KIOSK',
      orderType: 'TAKEAWAY',
      status: 'PLACED',
    });
    const b = data(await bill(cashier, { orderId: o.id }));
    expect(b).toMatchObject({
      isTable: false,
      orderType: 'TAKEAWAY',
      subtotalPaise: 20000,
      totalPaise: 21000,
    });
    expect(b.placeLabel).toBe(`Kiosk #${o.orderNumber}`);
  });

  it('numbers bills one after another, with no gaps or repeats, even when made at the same moment', async () => {
    const r = await restaurant();
    const owner2 = (await member(r.id, 'OWNER')).c;
    const targets = await Promise.all(
      Array.from({ length: 8 }, async (_, i) => {
        const t = await tableWithSession(r.id, `N${i}`);
        await makeOrder(r.id, [[r.dosa, 9000, 1]], { sessionId: t.sessionId });
        return t.sessionId;
      }),
    );
    const results = await Promise.all(
      targets.map((sessionId) => bill(owner2, { sessionId }, r.id)),
    );
    expect(results.every((x) => x.status === 201)).toBe(true);
    const nums = results.map((x) => data(x).billNumber).sort((a, b) => a - b);
    expect(nums).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    // Two cashiers pressing "bill" on the same table at once: one bill.
    const t = await tableWithSession(r.id, 'RACE');
    await makeOrder(r.id, [[r.dosa, 9000, 1]], { sessionId: t.sessionId });
    const race = await Promise.all(
      [1, 2, 3, 4].map(() => bill(owner2, { sessionId: t.sessionId }, r.id)),
    );
    expect(new Set(race.map((x) => data(x).id)).size).toBe(1);
    expect(await prisma.bill.count({ where: { restaurantId: r.id } })).toBe(9);

    // Numbers belong to a financial year: another year starts again at 1, this year carries on at 10.
    await prisma.bill.updateMany({
      where: { restaurantId: r.id },
      data: { financialYear: '2025-26' },
    });
    const t2 = await tableWithSession(r.id, 'NEXTYEAR');
    await makeOrder(r.id, [[r.dosa, 9000, 1]], { sessionId: t2.sessionId });
    expect(data(await bill(owner2, { sessionId: t2.sessionId }, r.id)).billNumber).toBe(1);
  });
});

describe('an open bill follows its orders and can be adjusted', () => {
  it('refreshes when more is ordered or an order is cancelled; keeps custom items and the discount', async () => {
    const { sessionId } = await tableWithSession(R.id, 'F1');
    const first = await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId, status: 'PREPARING' });
    const b = data(await bill(cashier, { sessionId }));
    expect(b.subtotalPaise).toBe(9000);

    await request(app)
      .post(U(`/${b.id}/items`))
      .set('Cookie', manager)
      .send({ name: 'Water bottle', quantity: 2, unitPricePaise: 2000 });
    const disc = await request(app)
      .put(U(`/${b.id}/discount`))
      .set('Cookie', owner)
      .send({ percent: 10, reason: 'Regular guest' });
    expect(data(disc)).toMatchObject({
      subtotalPaise: 13000, // 90 + 2 × 20
      discount: { kind: 'PERCENT', value: 1000, paise: 1300, reason: 'Regular guest' },
    });

    // More food is ordered; the bill picks it up the next time it is opened.
    await makeOrder(R.id, [[lassi, 10000, 1]], { sessionId, status: 'PLACED' });
    const refreshed = data(await get(cashier, b.id));
    expect(refreshed.subtotalPaise).toBe(23000);
    expect(refreshed.discount?.paise).toBe(2300);
    expect(refreshed.lines.map((l) => l.name)).toEqual(['Dosa', 'Lassi', 'Water bottle']);
    expect(refreshed.lines.at(-1)).toMatchObject({
      isCustom: true,
      quantity: 2,
      amountPaise: 4000,
    });

    await prisma.order.update({ where: { id: first.id }, data: { status: 'CANCELLED' } });
    expect(data(await get(cashier, b.id)).subtotalPaise).toBe(14000); // lassi + water

    // Remove the custom line and clear the discount.
    const water = refreshed.lines.find((l) => l.isCustom)!;
    expect(
      data(
        await request(app)
          .delete(U(`/${b.id}/items/${water.id}`))
          .set('Cookie', manager),
      ).subtotalPaise,
    ).toBe(10000);
    const cleared = data(
      await request(app)
        .delete(U(`/${b.id}/discount`))
        .set('Cookie', manager),
    );
    expect(cleared.discount).toBeNull();
    // Order items can't be removed from the bill.
    const dish = cleared.lines.find((l) => !l.isCustom)!;
    expect(
      (
        await request(app)
          .delete(U(`/${b.id}/items/${dish.id}`))
          .set('Cookie', manager)
      ).status,
    ).toBe(400);
  });

  it('validates discounts and custom items', async () => {
    const { sessionId } = await tableWithSession(R.id, 'V1');
    await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId });
    const b = data(await bill(cashier, { sessionId }));
    const put = (body: Record<string, unknown>) =>
      request(app)
        .put(U(`/${b.id}/discount`))
        .set('Cookie', manager)
        .send(body);
    expect((await put({ percent: 10 })).status).toBe(400); // reason needed
    expect((await put({ reason: 'x' })).status).toBe(400);
    expect((await put({ percent: 10, amountPaise: 100, reason: 'Both' })).status).toBe(400);
    expect((await put({ percent: 101, reason: 'Too much' })).status).toBe(400);
    expect((await put({ percent: 12.345, reason: 'Odd' })).status).toBe(400);
    expect((await put({ amountPaise: 9001, reason: 'More than the bill' })).status).toBe(400);
    expect((await put({ amountPaise: 9000, reason: 'Free meal' })).status).toBe(200);
    expect(data(await get(cashier, b.id)).totalPaise).toBe(0);
    const add = (body: Record<string, unknown>) =>
      request(app)
        .post(U(`/${b.id}/items`))
        .set('Cookie', manager)
        .send(body);
    expect((await add({ name: '', unitPricePaise: 100 })).status).toBe(400);
    expect((await add({ name: 'Tea', quantity: 0, unitPricePaise: 100 })).status).toBe(400);
    expect((await add({ name: 'Tea', unitPricePaise: -1 })).status).toBe(400);
  });
});

describe('GST and prices that include GST', () => {
  it('prices including GST: the total stays the price and the tax inside is shown', async () => {
    const r = await restaurant(5, true);
    const c = (await member(r.id, 'CASHIER')).c;
    const { sessionId } = await tableWithSession(r.id, 'G1');
    await makeOrder(r.id, [[r.dosa, 10500, 1]], { sessionId });
    const b = data(await bill(c, { sessionId }, r.id));
    expect(b).toMatchObject({
      pricesIncludeTax: true,
      subtotalPaise: 10500,
      taxableValuePaise: 10000,
      cgstPaise: 250,
      sgstPaise: 250,
      taxPaise: 500,
      totalPaise: 10500,
    });
  });

  it('a restaurant that charges no GST gets no tax lines and no GSTIN on the bill', async () => {
    const r = await restaurant(0);
    await prisma.restaurantBilling.create({
      data: { restaurantId: r.id, gstin: '27AAPFU0939F1ZV', fssaiNumber: '10019022000123' },
    });
    const c = (await member(r.id, 'CASHIER')).c;
    const { sessionId } = await tableWithSession(r.id, 'G2');
    await makeOrder(r.id, [[r.dosa, 9000, 1]], { sessionId, taxPercent: 0 });
    const b = data(await bill(c, { sessionId }, r.id));
    expect(b).toMatchObject({ taxPercent: 0, taxPaise: 0, cgstPaise: 0, totalPaise: 9000 });
    expect(b.header.gstin).toBeNull();
    expect(b.header.fssaiNumber).toBe('10019022000123');
  });

  it('GST-inclusive menu prices also apply to what a guest orders (cart total = price)', async () => {
    const r = await restaurant(5, true);
    const t = await prisma.table.create({
      data: { restaurantId: r.id, label: 'Q1', qrToken: nanoid(12) },
    });
    const res = await request(app)
      .post(`/api/v1/public/tables/${t.qrToken}/orders`)
      .set('X-Forwarded-For', nextIp())
      .send({ items: [{ dishId: r.dosa, quantity: 1 }] });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ subtotalPaise: 9000, totalPaise: 9000, taxPaise: 428 });
  });

  it('the bill header snapshots the restaurant details; open bills follow settings changes, paid bills do not', async () => {
    const { sessionId } = await tableWithSession(R.id, 'H1');
    await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId });
    const b = data(await bill(cashier, { sessionId }));
    await prisma.restaurantBilling.upsert({
      where: { restaurantId: R.id },
      create: {
        restaurantId: R.id,
        legalName: 'Spice Pvt Ltd',
        billFooter: 'Come again',
        billPrefix: 'SP',
      },
      update: { legalName: 'Spice Pvt Ltd', billFooter: 'Come again', billPrefix: 'SP' },
    });
    const open = data(await get(cashier, b.id));
    expect(open.header).toMatchObject({ name: 'Spice Pvt Ltd', footer: 'Come again' });
    expect(open.number).toBe(b.number); // the number never changes

    expect(
      (
        await request(app)
          .post(U(`/${b.id}/pay`))
          .set('Cookie', cashier)
          .send({ paymentMode: 'CASH' })
      ).status,
    ).toBe(200);
    await prisma.restaurantBilling.update({
      where: { restaurantId: R.id },
      data: { legalName: 'Changed Later' },
    });
    expect(data(await get(cashier, b.id)).header.name).toBe('Spice Pvt Ltd');
    await prisma.restaurantBilling.update({
      where: { restaurantId: R.id },
      data: { legalName: null, billFooter: null, billPrefix: null },
    });
  });
});

describe('paying, printing and voiding', () => {
  it('a table bill waits for its orders to be served; paying closes the table and completes the orders', async () => {
    const { sessionId } = await tableWithSession(R.id, 'PAY1');
    const o1 = await makeOrder(R.id, [[dosa, 9000, 1]], { sessionId, status: 'SERVED' });
    const o2 = await makeOrder(R.id, [[lassi, 10000, 1]], { sessionId, status: 'PREPARING' });
    const b = data(await bill(cashier, { sessionId }));
    expect(b.ordersInProgress).toBe(1);
    const pay = (mode = 'UPI') =>
      request(app)
        .post(U(`/${b.id}/pay`))
        .set('Cookie', cashier)
        .send({ paymentMode: mode });
    const early = await pay();
    expect(early.status).toBe(409);
    expect(early.body.error.message).toMatch(/still being prepared/);
    expect((await pay('BITCOIN')).status).toBe(400);

    await prisma.order.update({ where: { id: o2.id }, data: { status: 'SERVED' } });
    const paid = await pay('UPI');
    expect(paid.status).toBe(200);
    expect(data(paid)).toMatchObject({ status: 'PAID', paymentMode: 'UPI', ordersInProgress: 0 });
    expect(data(paid).paidAt).not.toBeNull();
    expect(data(paid).paidBy).not.toBeNull();
    expect(
      (await prisma.tableSession.findUnique({ where: { id: sessionId } }))!.closedAt,
    ).not.toBeNull();
    const statuses = (await prisma.order.findMany({ where: { id: { in: [o1.id, o2.id] } } })).map(
      (o) => o.status,
    );
    expect(statuses).toEqual(['COMPLETED', 'COMPLETED']);

    // Paid is final: pay again, edit, discount all refused; printing still works.
    expect((await pay()).status).toBe(409);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/items`))
          .set('Cookie', manager)
          .send({ name: 'Tea', unitPricePaise: 100 })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app)
          .put(U(`/${b.id}/discount`))
          .set('Cookie', manager)
          .send({ percent: 5, reason: 'Late' })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/print`))
          .set('Cookie', cashier)
      ).status,
    ).toBe(200);
    // The table can be billed again by the next guests (a new session), not this one.
    expect((await bill(cashier, { sessionId })).status).toBe(201); // returns the paid bill
    expect(await prisma.bill.count({ where: { sessionId } })).toBe(1);
    const log = await prisma.activityLog.findFirst({
      where: { entityId: b.id, action: 'bill.pay' },
    });
    expect(log?.meta).toMatchObject({ paymentMode: 'UPI', sessionClosed: true });
  });

  it('orders without a table are paid any time; an empty bill cannot be paid', async () => {
    const o = await makeOrder(R.id, [[dosa, 9000, 1]], { source: 'COUNTER', status: 'PLACED' });
    const b = data(await bill(cashier, { orderId: o.id }));
    const paid = await request(app)
      .post(U(`/${b.id}/pay`))
      .set('Cookie', cashier)
      .send({ paymentMode: 'CASH' });
    expect(paid.status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: o.id } }))!.status).toBe('PLACED'); // the kitchen carries on

    const empty = await makeOrder(R.id, [[dosa, 9000, 1]], { source: 'KIOSK', status: 'PLACED' });
    const e = data(await bill(cashier, { orderId: empty.id }));
    await prisma.order.update({ where: { id: empty.id }, data: { status: 'CANCELLED' } });
    expect(
      (
        await request(app)
          .post(U(`/${e.id}/pay`))
          .set('Cookie', cashier)
          .send({ paymentMode: 'CASH' })
      ).status,
    ).toBe(409);
  });

  it('counts prints and refuses to print a voided bill', async () => {
    const o = await makeOrder(R.id, [[dosa, 9000, 1]], { source: 'COUNTER', status: 'PLACED' });
    const b = data(await bill(cashier, { orderId: o.id }));
    const print = () =>
      request(app)
        .post(U(`/${b.id}/print`))
        .set('Cookie', cashier);
    expect(data(await print()).printedCount).toBe(1);
    expect(data(await print()).printedCount).toBe(2);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/void`))
          .set('Cookie', manager)
          .send({ reason: 'ab' })
      ).status,
    ).toBe(400);
    const voided = await request(app)
      .post(U(`/${b.id}/void`))
      .set('Cookie', manager)
      .send({ reason: 'Wrong table' });
    expect(data(voided)).toMatchObject({ status: 'VOID', voidReason: 'Wrong table' });
    expect(data(voided).voidedBy).not.toBeNull();
    expect((await print()).status).toBe(409);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/void`))
          .set('Cookie', manager)
          .send({ reason: 'Again' })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app)
          .post(U(`/${b.id}/pay`))
          .set('Cookie', cashier)
          .send({ paymentMode: 'CASH' })
      ).status,
    ).toBe(409);
    // A voided bill keeps its number, and the order can be billed again with the next number.
    const again = data(await bill(cashier, { orderId: o.id }));
    expect(again.id).not.toBe(b.id);
    expect(again.billNumber).toBeGreaterThan(b.billNumber);
    const log = await prisma.activityLog.findFirst({
      where: { entityId: b.id, action: 'bill.void' },
    });
    expect(log?.meta).toMatchObject({ reason: 'Wrong table', wasPaid: false });
  });

  it('a paid bill can be voided by the owner (with a reason)', async () => {
    const o = await makeOrder(R.id, [[dosa, 9000, 1]], { source: 'COUNTER', status: 'SERVED' });
    const b = data(await bill(cashier, { orderId: o.id }));
    await request(app)
      .post(U(`/${b.id}/pay`))
      .set('Cookie', cashier)
      .send({ paymentMode: 'CARD' });
    const voided = await request(app)
      .post(U(`/${b.id}/void`))
      .set('Cookie', owner)
      .send({ reason: 'Card declined later' });
    expect(data(voided).status).toBe('VOID');
    const log = await prisma.activityLog.findFirst({
      where: { entityId: b.id, action: 'bill.void' },
    });
    expect(log?.meta).toMatchObject({ wasPaid: true });
    expect(log?.actorId).toBe(ownerId);
  });
});

describe('the billing lists', () => {
  it('waiting: tables with orders, orders without a table, and bills not paid yet', async () => {
    const r = await restaurant();
    const c = (await member(r.id, 'CASHIER')).c;
    const t = await tableWithSession(r.id, 'W1');
    await makeOrder(r.id, [[r.dosa, 9000, 2]], { sessionId: t.sessionId, status: 'READY' });
    await makeOrder(r.id, [[r.dosa, 9000, 1]], { sessionId: t.sessionId, status: 'SERVED' });
    await tableWithSession(r.id, 'W-empty'); // no orders: not listed
    const k = await makeOrder(r.id, [[r.dosa, 9000, 1]], {
      source: 'KIOSK',
      orderType: 'TAKEAWAY',
      status: 'PLACED',
    });
    const done = await makeOrder(r.id, [[r.dosa, 9000, 1]], {
      source: 'COUNTER',
      status: 'SERVED',
    });
    await request(app).post(U('', r.id)).set('Cookie', c).send({ orderId: done.id });
    const doneBill = (await prisma.bill.findFirst({ where: { orderId: done.id } }))!;
    await request(app)
      .post(U(`/${doneBill.id}/pay`, r.id))
      .set('Cookie', c)
      .send({ paymentMode: 'CASH' });

    const res = await request(app).get(U('/waiting', r.id)).set('Cookie', c);
    expect(res.status).toBe(200);
    const items = res.body.data as {
      kind: string;
      placeLabel: string;
      orderCount: number;
      itemCount: number;
      estimatedTotalPaise: number;
      inProgressCount: number;
      bill: unknown;
      orderType: string;
    }[];
    expect(items.map((i) => i.placeLabel).sort()).toEqual(['Kiosk #' + k.orderNumber, 'W1'].sort());
    const table = items.find((i) => i.kind === 'TABLE')!;
    expect(table).toMatchObject({ orderCount: 2, itemCount: 3, inProgressCount: 1, bill: null });
    expect(table.estimatedTotalPaise).toBe(Math.round(18000 * 1.05) + Math.round(9000 * 1.05));
    expect(items.find((i) => i.kind === 'ORDER')).toMatchObject({
      orderType: 'TAKEAWAY',
      itemCount: 1,
    });

    // Once billed, the card carries the bill number.
    const made = data(
      await request(app).post(U('', r.id)).set('Cookie', c).send({ sessionId: t.sessionId }),
    );
    const after = (await request(app).get(U('/waiting', r.id)).set('Cookie', c)).body
      .data as typeof items;
    expect(after.find((i) => i.kind === 'TABLE')!.bill).toEqual({
      id: made.id,
      number: made.number,
    });
  });

  it('lists bills by day, status and search, with the day’s paid total', async () => {
    const r = await restaurant();
    const c = (await member(r.id, 'CASHIER')).c;
    const ids: string[] = [];
    for (const [label, status] of [
      ['L1', 'SERVED'],
      ['L2', 'SERVED'],
      ['L3', 'SERVED'],
    ] as const) {
      const t = await tableWithSession(r.id, label);
      await makeOrder(r.id, [[r.dosa, 9000, 1]], { sessionId: t.sessionId, status });
      ids.push(
        data(await request(app).post(U('', r.id)).set('Cookie', c).send({ sessionId: t.sessionId }))
          .id,
      );
    }
    await request(app)
      .post(U(`/${ids[0]}/pay`, r.id))
      .set('Cookie', c)
      .send({ paymentMode: 'CASH' });
    await request(app)
      .post(U(`/${ids[1]}/pay`, r.id))
      .set('Cookie', c)
      .send({ paymentMode: 'UPI' });
    const today = istDateString();
    const list = (q: Record<string, string>) =>
      request(app).get(U('', r.id)).query(q).set('Cookie', c);

    const all = await list({ date: today });
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(3);
    expect(all.body.meta.summary).toEqual({ paidCount: 2, paidPaise: 2 * 9500, openCount: 1 });
    expect((await list({ date: today, status: 'OPEN' })).body.data).toHaveLength(1);
    expect((await list({ date: '2020-01-01' })).body.data).toHaveLength(0);
    expect(
      (await list({ search: 'l2' })).body.data.map((b: { placeLabel: string }) => b.placeLabel),
    ).toEqual(['L2']);
    const byNumber = await list({
      search: `/${all.body.data.find((b: { placeLabel: string }) => b.placeLabel === 'L3').number.split('/')[1]}`,
    });
    expect(byNumber.body.data.map((b: { placeLabel: string }) => b.placeLabel)).toEqual(['L3']);
    expect((await list({ date: 'yesterday' })).status).toBe(400);
  });
});
