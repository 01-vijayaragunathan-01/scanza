import type { RestaurantAnalyticsDto } from '@scanzaa/shared';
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
const cookie = (userId: string, role: 'ADMIN' | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let R: string, other: string;
let admin: string, owner: string, manager: string, waiter: string, outsider: string;
let dosa: string, lassi: string;

const url = (rid: string, range?: string) =>
  `/api/v1/restaurants/${rid}/analytics/summary${range ? `?range=${range}` : ''}`;

let orderNo = 1;
async function order(
  rid: string,
  sessionId: string,
  status: 'PLACED' | 'SERVED' | 'COMPLETED' | 'CANCELLED',
  items: { dishId: string; price: number; qty: number }[],
  createdAt = new Date(),
) {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  return prisma.order.create({
    data: {
      restaurantId: rid,
      sessionId,
      orderDate: dateOnly(istDateString(createdAt)),
      orderNumber: orderNo++,
      status,
      source: 'WAITER',
      subtotalPaise: subtotal,
      taxPaise: 0,
      totalPaise: subtotal,
      createdAt,
      items: {
        create: items.map((i) => ({
          dishId: i.dishId,
          nameSnapshot: 'x',
          pricePaise: i.price,
          quantity: i.qty,
        })),
      },
    },
  });
}

beforeAll(async () => {
  const mk = async () => (await createTestUser()).id;
  const adminUser = await createTestUser({ platformRole: 'ADMIN' });
  admin = cookie(adminUser.id, 'ADMIN');
  R = (await createTestRestaurant(adminUser.id)).id;
  other = (await createTestRestaurant(adminUser.id)).id;

  const ownerId = await mk();
  const managerId = await mk();
  const waiterId = await mk();
  const outsiderId = await mk();
  await addMember(ownerId, R, 'OWNER');
  await addMember(managerId, R, 'MANAGER');
  await addMember(waiterId, R, 'WAITER');
  await addMember(outsiderId, other, 'OWNER');
  owner = cookie(ownerId);
  manager = cookie(managerId);
  waiter = cookie(waiterId);
  outsider = cookie(outsiderId);

  const cat = await prisma.menuCategory.create({ data: { restaurantId: R, name: 'Food' } });
  dosa = (
    await prisma.dish.create({
      data: { restaurantId: R, categoryId: cat.id, name: 'Dosa', priceInPaise: 9000 },
    })
  ).id;
  lassi = (
    await prisma.dish.create({
      data: { restaurantId: R, categoryId: cat.id, name: 'Lassi', priceInPaise: 5000 },
    })
  ).id;

  const t1 = await prisma.table.create({
    data: { restaurantId: R, label: 'T1', qrToken: nanoid(12) },
  });
  const t2 = await prisma.table.create({
    data: { restaurantId: R, label: 'T2', qrToken: nanoid(12) },
  });
  await prisma.table.create({
    data: { restaurantId: R, label: 'T3', qrToken: nanoid(12), isActive: false },
  });
  const open = await prisma.tableSession.create({ data: { restaurantId: R, tableId: t1.id } });
  const closed = await prisma.tableSession.create({
    data: { restaurantId: R, tableId: t2.id, closedAt: new Date() },
  });

  // Today: 2 dosa + 1 lassi (active), 1 dosa (completed), a cancelled order (ignored).
  await order(R, open.id, 'PLACED', [
    { dishId: dosa, price: 9000, qty: 2 },
    { dishId: lassi, price: 5000, qty: 1 },
  ]);
  await order(R, closed.id, 'COMPLETED', [{ dishId: dosa, price: 9000, qty: 1 }]);
  await order(R, open.id, 'CANCELLED', [{ dishId: lassi, price: 5000, qty: 9 }]);
  // Three days ago: only in 7d / 30d.
  await order(
    R,
    closed.id,
    'COMPLETED',
    [{ dishId: lassi, price: 5000, qty: 4 }],
    new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
  );
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('GET /restaurants/:rid/analytics/summary', () => {
  it('is for owners, managers and platform admins of this restaurant', async () => {
    expect((await request(app).get(url(R))).status).toBe(401);
    expect((await request(app).get(url(R)).set('Cookie', waiter)).status).toBe(403);
    expect((await request(app).get(url(R)).set('Cookie', outsider)).status).toBe(403);
    for (const c of [owner, manager, admin]) {
      expect((await request(app).get(url(R)).set('Cookie', c)).status).toBe(200);
    }
  });

  it("sums today's non-cancelled orders and ranks dishes", async () => {
    const res = await request(app).get(url(R)).set('Cookie', owner);
    const d = res.body.data as RestaurantAnalyticsDto;
    expect(d.range).toBe('today');
    expect(d.orders).toBe(2);
    expect(d.cancelledOrders).toBe(1);
    expect(d.revenuePaise).toBe(23000 + 9000);
    expect(d.avgOrderPaise).toBe(16000);
    expect(d.activeOrders).toBe(1);
    expect(d.tables).toEqual({ total: 2, occupied: 1 });
    expect(d.topDishes).toEqual([
      { dishId: dosa, name: 'Dosa', quantity: 3, revenuePaise: 27000 },
      { dishId: lassi, name: 'Lassi', quantity: 1, revenuePaise: 5000 },
    ]);
  });

  it('widens with the range', async () => {
    const res = await request(app).get(url(R, '7d')).set('Cookie', manager);
    const d = res.body.data as RestaurantAnalyticsDto;
    expect(d.orders).toBe(3);
    expect(d.revenuePaise).toBe(32000 + 20000);
    expect(d.topDishes[0]).toMatchObject({ name: 'Lassi', quantity: 5 });
  });

  it('rejects an unknown range and returns zeros for an empty restaurant', async () => {
    expect((await request(app).get(url(R, '1y')).set('Cookie', owner)).status).toBe(400);
    const res = await request(app).get(url(other)).set('Cookie', admin);
    const d = res.body.data as RestaurantAnalyticsDto;
    expect(d).toMatchObject({ orders: 0, revenuePaise: 0, avgOrderPaise: null, topDishes: [] });
  });
});
