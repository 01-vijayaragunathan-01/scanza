import type {
  BillDto,
  DayReportDto,
  DishDto,
  OfferDto,
  PlatformRole,
  PublicMenuDto,
} from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Prompt 31: offers (price cut, buy X get Y, bill discount) and combo dishes, applied by the server. */
const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let owner: string, manager: string, cashier: string, chef: string, outsider: string;
let rid: string, slug: string, qr: string, mains: string, breads: string;
let biryani: string, parotta: string, naan: string;
const S = (p: string) => `/api/v1/restaurants/${rid}${p}`;
const data = <T>(r: { body: { data: unknown } }) => r.body.data as T;
const offer = (body: Record<string, unknown>, c = owner) =>
  request(app).post(S('/offers')).set('Cookie', c).send(body);
const qrOrder = (items: object[]) =>
  request(app).post(`/api/v1/public/tables/${qr}/orders`).send({ items });
const lastItems = async () => {
  const o = await prisma.order.findFirstOrThrow({
    where: { restaurantId: rid },
    orderBy: { createdAt: 'desc' },
    include: { items: true },
  });
  return o;
};

beforeAll(async () => {
  const sa = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  const r = await createTestRestaurant(sa.id);
  rid = r.id;
  slug = r.slug;
  await prisma.restaurant.update({ where: { id: rid }, data: { taxPercent: 5 } });
  mains = (await prisma.menuCategory.create({ data: { restaurantId: rid, name: 'Mains' } })).id;
  breads = (await prisma.menuCategory.create({ data: { restaurantId: rid, name: 'Breads' } })).id;
  const mk = async (categoryId: string, name: string, priceInPaise: number) =>
    (await prisma.dish.create({ data: { restaurantId: rid, categoryId, name, priceInPaise } })).id;
  biryani = await mk(mains, 'Biryani', 24900);
  parotta = await mk(breads, 'Parotta', 3000);
  naan = await mk(breads, 'Naan', 4000);
  qr = `qr-${rid}`;
  await prisma.table.create({ data: { restaurantId: rid, label: 'T1', qrToken: qr } });
  const member = async (role: 'OWNER' | 'MANAGER' | 'CASHIER' | 'CHEF', restaurantId = rid) => {
    const u = await createTestUser({ name: `O ${role}` });
    await addMember(u.id, restaurantId, role);
    return as(u.id);
  };
  owner = await member('OWNER');
  manager = await member('MANAGER');
  cashier = await member('CASHIER');
  chef = await member('CHEF');
  outsider = await member('OWNER', (await createTestRestaurant(sa.id)).id);
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('managing offers', () => {
  it('Owner and Manager create and list; others cannot', async () => {
    const res = await offer({
      name: 'Biryani day',
      kind: 'PRICE_CUT',
      amountPaise: 5000,
      dishIds: [biryani],
    });
    expect(res.status).toBe(201);
    expect(data<OfferDto>(res)).toMatchObject({ isActive: true, amountPaise: 5000, percent: null });
    expect((await request(app).get(S('/offers')).set('Cookie', manager)).status).toBe(200);
    for (const c of [cashier, chef, outsider]) {
      expect((await request(app).get(S('/offers')).set('Cookie', c)).status).toBe(403);
    }
  });

  it('refuses rules that do not fit or point at another menu', async () => {
    const bad: Record<string, unknown>[] = [
      { name: 'No amount', kind: 'PRICE_CUT', dishIds: [biryani] },
      { name: 'Both', kind: 'PRICE_CUT', percent: 5, amountPaise: 5, dishIds: [biryani] },
      { name: 'No target', kind: 'PRICE_CUT', percent: 5 },
      { name: 'No counts', kind: 'BUY_X_GET_Y', dishIds: [parotta] },
      { name: 'Half a time', kind: 'ORDER_DISCOUNT', percent: 5, startTime: '10:00' },
      { name: 'Too big', kind: 'ORDER_DISCOUNT', percent: 101 },
    ];
    for (const b of bad) expect((await offer(b)).status, JSON.stringify(b)).toBe(400);
    const foreign = await prisma.dish.findFirstOrThrow({ where: { restaurantId: { not: rid } } });
    expect(
      (await offer({ name: 'Theirs', kind: 'PRICE_CUT', percent: 5, dishIds: [foreign.id] }))
        .status,
    ).toBe(400);
  });
});

describe('offers on orders and bills', () => {
  it('a price cut lowers the line and keeps the list price and the offer name', async () => {
    expect((await qrOrder([{ dishId: biryani, quantity: 2 }])).status).toBe(201);
    const o = await lastItems();
    expect(o.items[0]).toMatchObject({
      pricePaise: 19900,
      listPricePaise: 24900,
      offerName: 'Biryani day',
    });
    expect(o.subtotalPaise).toBe(39800);
  });

  it('buy 2 get 1 free: the free one is its own ₹0 line', async () => {
    const b = await offer({
      name: 'Parotta deal',
      kind: 'BUY_X_GET_Y',
      buyQty: 2,
      getQty: 1,
      dishIds: [parotta],
    });
    expect(b.status).toBe(201);
    expect((await qrOrder([{ dishId: parotta, quantity: 3 }])).status).toBe(201);
    const o = await lastItems();
    const lines = o.items
      .map((i) => [i.nameSnapshot, i.quantity, i.pricePaise])
      .sort((x, y) => Number(y[2]) - Number(x[2]));
    expect(lines).toEqual([
      ['Parotta', 2, 3000],
      ['Parotta (free)', 1, 0],
    ]);
    expect(o.subtotalPaise).toBe(6000);
  });

  it('paused or out-of-hours offers do nothing, and are not on the menu', async () => {
    const id = data<OfferDto>(
      await offer({ name: 'Naan cut', kind: 'PRICE_CUT', percent: 50, dishIds: [naan] }),
    ).id;
    const pause = await request(app)
      .patch(S(`/offers/${id}`))
      .set('Cookie', owner)
      .send({ isActive: false });
    expect(data<OfferDto>(pause).isActive).toBe(false);
    await qrOrder([{ dishId: naan, quantity: 1 }]);
    expect((await lastItems()).items[0]).toMatchObject({ pricePaise: 4000, offerName: null });
    const menu = data<PublicMenuDto>(
      await request(app).get(`/api/v1/public/restaurants/${slug}/menu`),
    );
    expect(menu.offers.map((o) => o.name).sort()).toEqual(['Biryani day', 'Parotta deal']);

    // On again, but only at an hour that is not now.
    const h = (new Date().getUTCHours() + 5 + 3) % 24; // about 3 hours from now in India
    const hh = String(h).padStart(2, '0');
    await request(app)
      .patch(S(`/offers/${id}`))
      .set('Cookie', owner)
      .send({ isActive: true, startTime: `${hh}:00`, endTime: `${hh}:30` });
    await qrOrder([{ dishId: naan, quantity: 1 }]);
    expect((await lastItems()).items[0]?.pricePaise).toBe(4000);
    const log = await prisma.activityLog.findMany({
      where: { entityId: id },
      orderBy: { createdAt: 'asc' },
    });
    expect(log.map((l) => l.action)).toEqual(['offer.create', 'offer.pause', 'offer.update']);
  });

  it('a bill above the minimum gets the whole-bill discount; the day report counts it', async () => {
    await offer({
      name: '10% above ₹500',
      kind: 'ORDER_DISCOUNT',
      percent: 10,
      minOrderPaise: 50000,
    });
    const quick = await request(app)
      .post(S('/bills/quick'))
      .set('Cookie', cashier)
      .send({ orderType: 'TAKEAWAY', items: [{ dishId: biryani, quantity: 3 }] });
    expect(quick.status).toBe(201);
    const bill = data<BillDto>(quick);
    // 3 × ₹199 = ₹597 − ₹59.70 = ₹537.30 + 5 % = ₹564.17 → ₹564
    expect(bill.subtotalPaise).toBe(59700);
    expect(bill.offer).toEqual({ name: '10% above ₹500', paise: 5970 });
    expect(bill.totalPaise).toBe(56400);
    const paid = await request(app)
      .post(S(`/bills/${bill.id}/pay`))
      .set('Cookie', cashier)
      .send({ paymentMode: 'CASH' });
    expect(paid.status).toBe(200);
    const report = data<DayReportDto>(
      await request(app).get(S('/bills/report')).set('Cookie', owner),
    );
    expect(report.sales.discountPaise).toBe(5970);

    const small = await request(app)
      .post(S('/bills/quick'))
      .set('Cookie', cashier)
      .send({ orderType: 'TAKEAWAY', items: [{ dishId: naan, quantity: 1 }] });
    expect(data<BillDto>(small).offer).toBeNull();
  });

  it('deleting an offer stops it; past orders keep its name', async () => {
    const all = data<OfferDto[]>(await request(app).get(S('/offers')).set('Cookie', owner));
    const day = all.find((o) => o.name === 'Biryani day')!;
    expect(
      (
        await request(app)
          .delete(S(`/offers/${day.id}`))
          .set('Cookie', owner)
      ).status,
    ).toBe(200);
    await qrOrder([{ dishId: biryani, quantity: 1 }]);
    expect((await lastItems()).items[0]?.pricePaise).toBe(24900);
    expect(await prisma.orderItem.count({ where: { offerName: 'Biryani day' } })).toBeGreaterThan(
      0,
    );
  });
});

describe('combo dishes', () => {
  it('a combo lists what is in it on the menu, the order and the kitchen', async () => {
    const res = await request(app)
      .post(S('/dishes'))
      .set('Cookie', manager)
      .send({
        categoryId: mains,
        name: 'Combo 1',
        priceInPaise: 29900,
        comboItems: [
          { name: 'Biryani', quantity: 1 },
          { name: 'Coke', quantity: 1 },
        ],
      });
    expect(res.status).toBe(201);
    const combo = data<DishDto>(res);
    expect(combo.comboItems).toHaveLength(2);
    await qrOrder([{ dishId: combo.id, quantity: 1 }]);
    expect((await lastItems()).items[0]?.nameSnapshot).toBe('Combo 1 (1× Biryani, 1× Coke)');
    const plain = await request(app)
      .patch(S(`/dishes/${combo.id}`))
      .set('Cookie', owner)
      .send({ comboItems: null });
    expect(data<DishDto>(plain).comboItems).toBeNull();
  });
});
