import type { PlatformOverviewDto, PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

const app = createApp();
const as = (userId: string, platformRole: PlatformRole | null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole })}`;

let admin: { id: string; cookie: string };
let sales: { id: string; cookie: string };
let staffOnly: { id: string; cookie: string };

beforeAll(async () => {
  const mk = async (role: PlatformRole | null) => {
    const u = await createTestUser(role ? { platformRole: role } : {});
    return { id: u.id, cookie: as(u.id, role) };
  };
  admin = await mk('ADMIN');
  sales = await mk('SALES_EXECUTIVE');
  staffOnly = await mk(null);

  // The sales exec owns two leads; one became a (draft) restaurant.
  const won = await prisma.lead.create({
    data: {
      restaurantName: 'Won Place',
      contactName: 'A B',
      phone: '9999999999',
      status: 'WON',
      assignedToId: sales.id,
    },
  });
  await prisma.lead.create({
    data: {
      restaurantName: 'New Place',
      contactName: 'C D',
      phone: '9999999998',
      assignedToId: sales.id,
    },
  });
  const r = await createTestRestaurant(admin.id);
  await prisma.restaurant.update({
    where: { id: r.id },
    data: { leadId: won.id, status: 'DRAFT' },
  });
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('GET /platform/overview', () => {
  it('needs a session and a platform role', async () => {
    expect((await request(app).get('/api/v1/platform/overview')).status).toBe(401);
    const res = await request(app).get('/api/v1/platform/overview').set('Cookie', staffOnly.cookie);
    expect(res.status).toBe(403);
  });

  it('gives a sales executive only their own restaurants and leads, and no platform totals', async () => {
    const res = await request(app).get('/api/v1/platform/overview').set('Cookie', sales.cookie);
    expect(res.status).toBe(200);
    const data = res.body.data as PlatformOverviewDto;
    expect(data.restaurants).toEqual({ total: 1, byStatus: { DRAFT: 1, ACTIVE: 0, SUSPENDED: 0 } });
    expect(data.leads.total).toBe(2);
    expect(data.leads.byStatus).toMatchObject({ NEW: 1, WON: 1, CONTACTED: 0, DEMO: 0, LOST: 0 });
    expect(data.ordersToday).toBeNull();
    expect(data.team).toBeNull();
  });

  it('gives admins platform-wide counts', async () => {
    const res = await request(app).get('/api/v1/platform/overview').set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    const data = res.body.data as PlatformOverviewDto;
    expect(data.restaurants.total).toBeGreaterThanOrEqual(1);
    expect(data.restaurants.byStatus.DRAFT).toBeGreaterThanOrEqual(1);
    expect(data.leads.total).toBeGreaterThanOrEqual(2);
    expect(typeof data.ordersToday).toBe('number');
    expect(data.team!.admins).toBeGreaterThanOrEqual(1);
    expect(data.team!.salesExecutives).toBeGreaterThanOrEqual(1);
  });
});
