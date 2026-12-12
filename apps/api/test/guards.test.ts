import { Permission, type PlatformRole } from '@scanzaa/shared';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCESS_COOKIE, JWT_AUDIENCE, JWT_ISSUER } from '../src/config/auth';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { authenticate } from '../src/middlewares/authenticate';
import { errorHandler } from '../src/middlewares/errorHandler';
import {
  requirePermission,
  requirePlatformRole,
  requireRestaurantRole,
} from '../src/middlewares/guards';
import { ok } from '../src/utils/response';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

// Minimal app wiring the guards in SCANZAA.md Rule 14 order.
const app = express();
app.use(cookieParser());
app.get(
  '/r/:rid/menu',
  authenticate,
  requireRestaurantRole(),
  requirePermission(Permission.MENU_MANAGE),
  (req, res) => ok(res, { role: req.auth?.restaurantRole ?? null }),
);
app.get(
  '/r/:rid/dishes/availability',
  authenticate,
  requireRestaurantRole(),
  requirePermission(Permission.DISH_AVAILABILITY),
  (_req, res) => ok(res, 'ok'),
);
app.get('/platform/users', authenticate, requirePlatformRole('SUPER_ADMIN'), (_req, res) =>
  ok(res, 'ok'),
);
app.use(errorHandler);

const cookieFor = (userId: string, platformRole: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole })}`;

let restaurantA: string;
let restaurantB: string;
const users: Record<string, string> = {};

beforeAll(async () => {
  const superAdmin = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  const admin = await createTestUser({ platformRole: 'ADMIN' });
  const sales = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
  const manager = await createTestUser();
  const waiter = await createTestUser();
  const chef = await createTestUser();
  const exManager = await createTestUser();
  restaurantA = (await createTestRestaurant(superAdmin.id)).id;
  restaurantB = (await createTestRestaurant(superAdmin.id)).id;
  await addMember(manager.id, restaurantA, 'MANAGER');
  await addMember(waiter.id, restaurantA, 'WAITER');
  await addMember(chef.id, restaurantA, 'CHEF');
  const m = await addMember(exManager.id, restaurantA, 'MANAGER');
  await prisma.restaurantMember.update({ where: { id: m.id }, data: { isActive: false } });
  Object.assign(users, {
    superAdmin: superAdmin.id,
    admin: admin.id,
    sales: sales.id,
    manager: manager.id,
    waiter: waiter.id,
    chef: chef.id,
    exManager: exManager.id,
  });
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('authenticate', () => {
  it('401 without a cookie', async () => {
    const res = await request(app).get(`/r/${restaurantA}/menu`);
    expect(res.status).toBe(401);
  });

  it('401 TOKEN_EXPIRED for an expired token', async () => {
    const expired = jwt.sign(
      { pr: null, typ: 'access', exp: Math.floor(Date.now() / 1000) - 60 },
      env.JWT_ACCESS_SECRET,
      { subject: users.manager, issuer: JWT_ISSUER, audience: JWT_AUDIENCE },
    );
    const res = await request(app)
      .get(`/r/${restaurantA}/menu`)
      .set('Cookie', `${ACCESS_COOKIE}=${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('401 for a token signed with another secret', async () => {
    const forged = jwt.sign({ pr: 'SUPER_ADMIN', typ: 'access' }, 'x'.repeat(64), {
      subject: users.manager,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const res = await request(app)
      .get('/platform/users')
      .set('Cookie', `${ACCESS_COOKIE}=${forged}`);
    expect(res.status).toBe(401);
  });
});

describe('requireRestaurantRole + requirePermission', () => {
  it('manager of A can manage A’s menu', async () => {
    const res = await request(app)
      .get(`/r/${restaurantA}/menu`)
      .set('Cookie', cookieFor(users.manager!));
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('MANAGER');
  });

  it('manager of A cannot touch restaurant B (tenant isolation)', async () => {
    const res = await request(app)
      .get(`/r/${restaurantB}/menu`)
      .set('Cookie', cookieFor(users.manager!));
    expect(res.status).toBe(403);
  });

  it('waiter of A is a member but lacks menu.manage', async () => {
    const res = await request(app)
      .get(`/r/${restaurantA}/menu`)
      .set('Cookie', cookieFor(users.waiter!));
    expect(res.status).toBe(403);
  });

  it('chef can toggle dish availability but not manage the menu', async () => {
    const cookie = cookieFor(users.chef!);
    expect(
      (await request(app).get(`/r/${restaurantA}/dishes/availability`).set('Cookie', cookie))
        .status,
    ).toBe(200);
    expect((await request(app).get(`/r/${restaurantA}/menu`).set('Cookie', cookie)).status).toBe(
      403,
    );
  });

  it('a deactivated membership is rejected', async () => {
    const res = await request(app)
      .get(`/r/${restaurantA}/menu`)
      .set('Cookie', cookieFor(users.exManager!));
    expect(res.status).toBe(403);
  });

  it('ADMIN passes the restaurant guard without a membership', async () => {
    const res = await request(app)
      .get(`/r/${restaurantB}/menu`)
      .set('Cookie', cookieFor(users.admin!, 'ADMIN'));
    expect(res.status).toBe(200);
  });

  it('SALES_EXECUTIVE is not let into restaurants', async () => {
    const res = await request(app)
      .get(`/r/${restaurantA}/menu`)
      .set('Cookie', cookieFor(users.sales!, 'SALES_EXECUTIVE'));
    expect(res.status).toBe(403);
  });
});

describe('requirePlatformRole', () => {
  it('allows SUPER_ADMIN and blocks ADMIN', async () => {
    const sa = await request(app)
      .get('/platform/users')
      .set('Cookie', cookieFor(users.superAdmin!, 'SUPER_ADMIN'));
    const ad = await request(app)
      .get('/platform/users')
      .set('Cookie', cookieFor(users.admin!, 'ADMIN'));
    expect(sa.status).toBe(200);
    expect(ad.status).toBe(403);
  });
});
