import {
  viewToOrder,
  type DishInsightDto,
  type PlatformRole,
  type RestaurantInsightDto,
} from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Prompt 33: anonymous dish views and order counts, for the Super Admin only. */
const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let sa: string, admin: string, sales: string, owner: string;
let R: { id: string; slug: string }, other: { id: string; slug: string };
let dosa: string, idli: string, gone: string, foreign: string;
const views = (slug: string, dishIds: string[]) =>
  request(app).post(`/api/v1/public/restaurants/${slug}/views`).send({ dishIds });
const order = (items: object[]) =>
  request(app).post(`/api/v1/public/tables/qr-${R.id}/orders`).send({ items });

beforeAll(async () => {
  const saUser = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  sa = as(saUser.id, 'SUPER_ADMIN');
  admin = as((await createTestUser({ platformRole: 'ADMIN' })).id, 'ADMIN');
  sales = as((await createTestUser({ platformRole: 'SALES_EXECUTIVE' })).id, 'SALES_EXECUTIVE');
  const mk = async () => {
    const r = await createTestRestaurant(saUser.id);
    return { id: r.id, slug: r.slug };
  };
  R = await mk();
  other = await mk();
  const cat = await prisma.menuCategory.create({ data: { restaurantId: R.id, name: 'Tiffin' } });
  const dish = async (
    restaurantId: string,
    categoryId: string,
    name: string,
    price: number,
    extra = {},
  ) =>
    (
      await prisma.dish.create({
        data: { restaurantId, categoryId, name, priceInPaise: price, ...extra },
      })
    ).id;
  dosa = await dish(R.id, cat.id, 'Dosa', 8000);
  idli = await dish(R.id, cat.id, 'Idli', 5000);
  gone = await dish(R.id, cat.id, 'Gone', 1000, { deletedAt: new Date() });
  const oc = await prisma.menuCategory.create({ data: { restaurantId: other.id, name: 'X' } });
  foreign = await dish(other.id, oc.id, 'Theirs', 1000);
  await prisma.table.create({ data: { restaurantId: R.id, label: 'T1', qrToken: `qr-${R.id}` } });
  const o = await createTestUser();
  await addMember(o.id, R.id, 'OWNER');
  owner = as(o.id);
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('recording dish views (website)', () => {
  it('counts repeats, skips dishes that are not this restaurant’s live dishes', async () => {
    const res = await views(R.slug, [dosa, dosa, dosa, idli, gone, foreign, 'nope']);
    expect(res.status).toBe(202);
    expect(res.body.data).toEqual({ counted: 4 });
    await views(R.slug, [dosa]);
    const rows = await prisma.dishViewDay.findMany({ where: { restaurantId: R.id } });
    expect(Object.fromEntries(rows.map((r) => [r.dishId, r.views]))).toEqual({
      [dosa]: 4,
      [idli]: 1,
    });
    expect(Object.keys(rows[0]!).sort()).toEqual(['day', 'dishId', 'restaurantId', 'views']);
  });

  it('refuses bad batches and unknown or draft restaurants', async () => {
    expect((await views(R.slug, [])).status).toBe(400);
    expect((await views(R.slug, Array(51).fill(dosa))).status).toBe(400);
    expect((await views('no-such-place', [dosa])).status).toBe(404);
    await prisma.restaurant.update({ where: { id: other.id }, data: { status: 'DRAFT' } });
    expect((await views(other.slug, [foreign])).status).toBe(404);
  });
});

describe('insights (Super Admin only)', () => {
  it('per restaurant and per dish: views, orders, quantity, revenue; cancelled orders left out', async () => {
    expect(
      (
        await order([
          { dishId: dosa, quantity: 2 },
          { dishId: idli, quantity: 1 },
        ])
      ).status,
    ).toBe(201);
    expect((await order([{ dishId: dosa, quantity: 1 }])).status).toBe(201);
    expect((await order([{ dishId: idli, quantity: 5 }])).status).toBe(201);
    const last = await prisma.order.findFirstOrThrow({
      where: { restaurantId: R.id },
      orderBy: { createdAt: 'desc' },
    });
    await prisma.order.update({ where: { id: last.id }, data: { status: 'CANCELLED' } });

    const all = await request(app).get('/api/v1/platform/insights').set('Cookie', sa);
    expect(all.status).toBe(200);
    const mine = (all.body.data as RestaurantInsightDto[]).find((x) => x.restaurantId === R.id);
    expect(mine).toMatchObject({ views: 5, orders: 2, quantity: 4, revenuePaise: 29000 });
    expect(mine?.siteUrl).toContain(R.slug);

    const res = await request(app).get(`/api/v1/platform/insights/${R.id}`).set('Cookie', sa);
    const byName = Object.fromEntries(
      (res.body.data as DishInsightDto[]).map((d) => [
        d.name,
        [d.views, d.orders, d.quantity, d.revenuePaise],
      ]),
    );
    expect(byName).toEqual({ Dosa: [4, 2, 3, 24000], Idli: [1, 1, 1, 5000] });
    expect(viewToOrder({ views: 4, orders: 2 })).toBe(50);
    expect(viewToOrder({ views: 0, orders: 2 })).toBeNull();
  });

  it('a date range in the past has nothing', async () => {
    const res = await request(app)
      .get(`/api/v1/platform/insights/${R.id}`)
      .query({ from: '2020-01-01', to: '2020-01-31' })
      .set('Cookie', sa);
    expect((res.body.data as DishInsightDto[]).every((d) => d.views === 0 && d.orders === 0)).toBe(
      true,
    );
    expect(res.body.meta.range).toEqual({ from: '2020-01-01', to: '2020-01-31' });
    expect(
      (
        await request(app)
          .get('/api/v1/platform/insights')
          .query({ from: '2026-02-30' })
          .set('Cookie', sa)
      ).status,
    ).toBe(400);
  });

  it('nobody else: Admin, Sales, the restaurant’s own Owner', async () => {
    for (const c of [admin, sales, owner]) {
      expect((await request(app).get('/api/v1/platform/insights').set('Cookie', c)).status).toBe(
        403,
      );
      expect(
        (await request(app).get(`/api/v1/platform/insights/${R.id}`).set('Cookie', c)).status,
      ).toBe(403);
    }
    expect((await request(app).get('/api/v1/platform/insights')).status).toBe(401);
  });
});
