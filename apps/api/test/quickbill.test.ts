import type { BillDto, DayReportDto, PlatformRole } from '@scanzaa/shared';
import { nanoid } from 'nanoid';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { istDateString } from '../src/utils/time';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Counter quick bill and the day-end report (SCANZAA.md Prompt 25). */
const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let adminId: string, admin: string;
let R: { id: string; dosa: string; lassi: string; soldOut: string };
let owner: string, manager: string, cashier: string, waiter: string, chef: string, outsider: string;

const U = (path = '', rid = R.id) => `/api/v1/restaurants/${rid}/bills${path}`;
const quick = (c: string, body: Record<string, unknown>, rid = R.id) =>
  request(app).post(U('/quick', rid)).set('Cookie', c).send(body);
const data = <T = BillDto>(res: { body: { data: unknown } }) => res.body.data as T;

async function member(rid: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF' | 'CASHIER') {
  const u = await createTestUser({ name: `Q ${role}` });
  await addMember(u.id, rid, role);
  return cookie(u.id);
}
async function restaurant(taxPercent = 5) {
  const r = await createTestRestaurant(adminId);
  await prisma.restaurant.update({ where: { id: r.id }, data: { taxPercent } });
  const cat = await prisma.menuCategory.create({ data: { restaurantId: r.id, name: 'Food' } });
  const mk = (name: string, price: number, extra: Record<string, unknown> = {}) =>
    prisma.dish
      .create({
        data: { restaurantId: r.id, categoryId: cat.id, name, priceInPaise: price, ...extra },
      })
      .then((d) => d.id);
  return {
    ...r,
    dosa: await mk('Dosa', 9000),
    lassi: await mk('Lassi', 10000),
    soldOut: await mk('Sold out', 5000, { isAvailable: false }),
  };
}

beforeAll(async () => {
  adminId = (await createTestUser({ platformRole: 'ADMIN' })).id;
  // Billing is for the restaurant and the Scanzaa admins (2026-12-24); a Sales Executive is still refused.
  admin = cookie((await createTestUser({ platformRole: 'SALES_EXECUTIVE' })).id, 'SALES_EXECUTIVE');
  R = await restaurant();
  owner = await member(R.id, 'OWNER');
  manager = await member(R.id, 'MANAGER');
  cashier = await member(R.id, 'CASHIER');
  waiter = await member(R.id, 'WAITER');
  chef = await member(R.id, 'CHEF');
  outsider = await member((await restaurant()).id, 'OWNER');
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('GET /bills/menu', () => {
  it('lists what can be sold, only to billing staff', async () => {
    const res = await request(app).get(U('/menu')).set('Cookie', cashier);
    expect(res.status).toBe(200);
    const names = res.body.data.categories.flatMap((c: { dishes: { name: string }[] }) =>
      c.dishes.map((d) => d.name),
    );
    expect(names.sort()).toEqual(['Dosa', 'Lassi']); // the sold-out dish is not offered
    for (const c of [waiter, chef, outsider, admin]) {
      expect((await request(app).get(U('/menu')).set('Cookie', c)).status).toBe(403);
    }
  });
});

describe('POST /bills/quick', () => {
  it('takeaway: a COUNTER order and its bill, sent to the kitchen by default', async () => {
    const res = await quick(cashier, {
      orderType: 'TAKEAWAY',
      items: [
        { dishId: R.dosa, quantity: 2 },
        { dishId: R.lassi, quantity: 1 },
      ],
    });
    expect(res.status).toBe(201);
    const b = data(res);
    // ₹280 + 5 % = 294.00
    expect(b).toMatchObject({
      status: 'OPEN',
      isTable: false,
      orderType: 'TAKEAWAY',
      subtotalPaise: 28000,
      totalPaise: 29400,
    });
    expect(b.placeLabel).toMatch(/^Counter #\d+$/);
    const order = (await prisma.bill.findUnique({ where: { id: b.id }, include: { order: true } }))!
      .order!;
    expect(order).toMatchObject({
      source: 'COUNTER',
      orderType: 'TAKEAWAY',
      status: 'ACCEPTED',
      sessionId: null,
      totalPaise: 29400,
    });
    // The kitchen sees it like any other active order.
    const live = await request(app)
      .get(`/api/v1/restaurants/${R.id}/orders`)
      .query({ active: 'true' })
      .set('Cookie', chef);
    expect(
      live.body.data.some(
        (o: { id: string; source: string }) => o.id === order.id && o.source === 'COUNTER',
      ),
    ).toBe(true);
    const log = await prisma.activityLog.findFirst({
      where: { entityId: b.id, action: 'bill.quick' },
    });
    expect(log?.meta).toMatchObject({ orderType: 'TAKEAWAY', sendToKitchen: true });
  });

  it('not sent to the kitchen: nothing to cook, so it can be paid at once and then completes', async () => {
    const b = data(
      await quick(manager, {
        orderType: 'DINE_IN',
        sendToKitchen: false,
        items: [{ dishId: R.lassi, quantity: 1 }],
        customerName: 'Walk-in',
        customerPhone: '9876543210',
      }),
    );
    const order = (await prisma.bill.findUnique({ where: { id: b.id }, include: { order: true } }))!
      .order!;
    expect(order).toMatchObject({ status: 'SERVED', customerName: 'Walk-in' });
    const kitchen = await request(app)
      .get(`/api/v1/restaurants/${R.id}/orders`)
      .query({ active: 'true' })
      .set('Cookie', chef);
    expect(kitchen.body.data.some((o: { id: string }) => o.id === order.id)).toBe(false);
    const paid = await request(app)
      .post(U(`/${b.id}/pay`))
      .set('Cookie', cashier)
      .send({ paymentMode: 'CASH' });
    expect(paid.status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: order.id } }))!.status).toBe('COMPLETED');
  });

  it('dine in at a table: the order joins the table session and its bill', async () => {
    const t = await prisma.table.create({
      data: { restaurantId: R.id, label: 'Q-T1', qrToken: nanoid(12) },
    });
    const first = data(
      await quick(cashier, {
        orderType: 'DINE_IN',
        tableId: t.id,
        sendToKitchen: false,
        items: [{ dishId: R.dosa, quantity: 1 }],
      }),
    );
    expect(first).toMatchObject({ isTable: true, placeLabel: 'Q-T1', subtotalPaise: 9000 });
    const second = data(
      await quick(cashier, {
        orderType: 'DINE_IN',
        tableId: t.id,
        sendToKitchen: false,
        items: [{ dishId: R.lassi, quantity: 1 }],
      }),
    );
    expect(second.id).toBe(first.id); // same table, same open bill
    expect(second.subtotalPaise).toBe(19000);
    const sessionId = (await prisma.bill.findUnique({ where: { id: first.id } }))!.sessionId;
    expect(await prisma.bill.count({ where: { sessionId } })).toBe(1);
  });

  it('custom items need the right to adjust bills; they land on the bill', async () => {
    const body = {
      orderType: 'TAKEAWAY',
      items: [{ dishId: R.dosa, quantity: 1 }],
      customItems: [{ name: 'Carry bag', quantity: 2, unitPricePaise: 500 }],
    };
    const denied = await quick(cashier, body);
    expect(denied.status).toBe(403);
    const before = await prisma.order.count({ where: { restaurantId: R.id } });
    expect(before).toBeGreaterThan(0);
    const ok = await quick(owner, body);
    expect(ok.status).toBe(201);
    const b = data(ok);
    expect(b.subtotalPaise).toBe(9000 + 1000);
    expect(b.lines.at(-1)).toMatchObject({
      name: 'Carry bag',
      isCustom: true,
      quantity: 2,
      amountPaise: 1000,
    });
    // The refused request placed no order at all.
    expect(await prisma.order.count({ where: { restaurantId: R.id } })).toBe(before + 1);
  });

  it('refuses bad input, unavailable dishes, strangers and other restaurants', async () => {
    const good = { orderType: 'TAKEAWAY', items: [{ dishId: R.dosa, quantity: 1 }] };
    expect((await quick(cashier, { ...good, items: [] })).status).toBe(400);
    expect(
      (await quick(cashier, { ...good, items: [{ dishId: R.dosa, quantity: 0 }] })).status,
    ).toBe(400);
    expect((await quick(cashier, { ...good, orderType: 'EAT_HERE' })).status).toBe(400);
    expect((await quick(cashier, { ...good, tableId: 'x' })).status).toBe(400); // takeaway has no table
    expect(
      (await quick(cashier, { orderType: 'DINE_IN', tableId: 'missing', items: good.items }))
        .status,
    ).toBe(404);
    const unavailable = await quick(cashier, {
      ...good,
      items: [{ dishId: R.soldOut, quantity: 1 }],
    });
    expect(unavailable.status).toBe(409);
    expect(unavailable.body.error.code).toBe('DISH_UNAVAILABLE');
    for (const c of [waiter, chef, outsider, admin])
      expect((await quick(c, good)).status).toBe(403);
    expect((await request(app).post(U('/quick')).send(good)).status).toBe(401);
    const off = await prisma.table.create({
      data: { restaurantId: R.id, label: 'Q-OFF', qrToken: nanoid(12), isActive: false },
    });
    expect(
      (await quick(cashier, { orderType: 'DINE_IN', tableId: off.id, items: good.items })).status,
    ).toBe(409);
  });
});

describe('GET /bills/report', () => {
  it('adds up a day: sales, GST, discounts, payment modes, sources, voids and open bills', async () => {
    const r = await restaurant();
    const c = await member(r.id, 'CASHIER');
    const o = await member(r.id, 'OWNER');
    const m = await member(r.id, 'MANAGER');
    const mkQuick = async (items: [string, number][], type: 'DINE_IN' | 'TAKEAWAY' = 'TAKEAWAY') =>
      data(
        await quick(
          c,
          {
            orderType: type,
            sendToKitchen: false,
            items: items.map(([dishId, quantity]) => ({ dishId, quantity })),
          },
          r.id,
        ),
      );
    const pay = (id: string, mode: string) =>
      request(app)
        .post(U(`/${id}/pay`, r.id))
        .set('Cookie', c)
        .send({ paymentMode: mode });

    // A: 2 dosa = ₹180 + 5 % (4.50 + 4.50) = 189.00 → cash
    const a = await mkQuick([[r.dosa, 2]]);
    await pay(a.id, 'CASH');
    // B: 1 dosa + 1 lassi = ₹190, 10 % off = 171, + 5 % (4.275 → 4.28 each half = 8.56) = 179.56 → ₹180, UPI
    const b = await mkQuick(
      [
        [r.dosa, 1],
        [r.lassi, 1],
      ],
      'DINE_IN',
    );
    await request(app)
      .put(U(`/${b.id}/discount`, r.id))
      .set('Cookie', o)
      .send({ percent: 10, reason: 'Regular' });
    await pay(b.id, 'UPI');
    // C: voided after being paid
    const v = await mkQuick([[r.lassi, 3]]);
    await pay(v.id, 'CARD');
    await request(app)
      .post(U(`/${v.id}/void`, r.id))
      .set('Cookie', m)
      .send({ reason: 'Wrong amount' });
    // D: still open
    const open = await mkQuick([[r.lassi, 1]]);

    const res = await request(app).get(U('/report', r.id)).set('Cookie', c);
    expect(res.status).toBe(200);
    const d = data<DayReportDto>(res);
    expect(d.date).toBe(istDateString());
    expect(d.sales).toMatchObject({
      billCount: 2,
      subtotalPaise: 18000 + 19000,
      discountPaise: 1900,
      taxableValuePaise: 18000 + 17100,
      cgstPaise: 450 + 428,
      sgstPaise: 450 + 428,
      totalPaise: 18900 + 18000,
    });
    expect(d.sales.roundOffPaise).toBe(18000 - 17956); // B: 179.56 → 180
    expect(
      d.sales.taxableValuePaise + d.sales.cgstPaise + d.sales.sgstPaise + d.sales.roundOffPaise,
    ).toBe(d.sales.totalPaise);
    expect(d.byPayment).toEqual([
      { mode: 'CASH', count: 1, totalPaise: 18900 },
      { mode: 'UPI', count: 1, totalPaise: 18000 },
      { mode: 'CARD', count: 0, totalPaise: 0 }, // C was voided
      { mode: 'OTHER', count: 0, totalPaise: 0 },
    ]);
    expect(d.bySource).toEqual([
      { source: 'TABLE', count: 0, totalPaise: 0 },
      { source: 'KIOSK', count: 0, totalPaise: 0 },
      { source: 'COUNTER', count: 2, totalPaise: 36900 },
    ]);
    expect(d.byType).toEqual([
      { orderType: 'DINE_IN', count: 1, totalPaise: 18000 },
      { orderType: 'TAKEAWAY', count: 1, totalPaise: 18900 },
    ]);
    expect(d.byTaxRate).toEqual([
      { taxPercent: 5, taxableValuePaise: 35100, cgstPaise: 878, sgstPaise: 878 },
    ]);
    expect(d.voided).toMatchObject({ count: 1, totalPaise: 31500 });
    expect(d.voided.bills[0]).toMatchObject({
      reason: 'Wrong amount',
      wasPaid: true,
      totalPaise: 31500,
    });
    expect(d.open).toEqual({ count: 1, totalPaise: 10500 });
    expect(open.totalPaise).toBe(10500);
    expect(d.items).toEqual([
      { name: 'Dosa', quantity: 3, amountPaise: 27000 },
      { name: 'Lassi', quantity: 1, amountPaise: 10000 },
    ]);
    expect(d.header.name).toMatch(/^Test /);
  });

  it('is by day (IST), validates the date, and is for billing staff only', async () => {
    const tomorrow = istDateString(new Date(Date.now() + 86_400_000));
    const empty = data<DayReportDto>(
      await request(app).get(U('/report')).query({ date: tomorrow }).set('Cookie', owner),
    );
    expect(empty.sales.billCount).toBe(0);
    expect(empty.sales.totalPaise).toBe(0);
    expect(empty.byPayment.every((p) => p.count === 0)).toBe(true);
    expect(
      (await request(app).get(U('/report')).query({ date: '18-12-2026' }).set('Cookie', owner))
        .status,
    ).toBe(400);
    for (const c of [waiter, chef, outsider, admin]) {
      expect((await request(app).get(U('/report')).set('Cookie', c)).status).toBe(403);
    }
    // A bill paid yesterday belongs to yesterday's report, not today's.
    const b = data(
      await quick(cashier, {
        orderType: 'TAKEAWAY',
        sendToKitchen: false,
        items: [{ dishId: R.dosa, quantity: 1 }],
      }),
    );
    await request(app)
      .post(U(`/${b.id}/pay`))
      .set('Cookie', cashier)
      .send({ paymentMode: 'CASH' });
    const report = async (date?: string) =>
      data<DayReportDto>(
        await request(app)
          .get(U('/report'))
          .query(date ? { date } : {})
          .set('Cookie', owner),
      );
    const todayBefore = (await report()).sales;
    const yesterday = new Date(Date.now() - 86_400_000);
    await prisma.bill.update({ where: { id: b.id }, data: { paidAt: yesterday } });
    const todayAfter = (await report()).sales;
    const past = (await report(istDateString(yesterday))).sales;
    expect(todayAfter.billCount).toBe(todayBefore.billCount - 1);
    expect(todayAfter.totalPaise).toBe(todayBefore.totalPaise - 9500);
    expect(past.billCount).toBe(1);
    expect(past.totalPaise).toBe(9500); // ₹94.50 rounds to ₹95
  });
});
