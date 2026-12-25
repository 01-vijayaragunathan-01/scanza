import { assignableRestaurantRoles, canManageStaffRole, type PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { startOfIstDay } from '../src/utils/time';
import {
  addMember,
  cleanupTestData,
  createTestRestaurant,
  createTestUser,
  testEmail,
} from './helpers';

const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

type U = { id: string; c: string; memberId: string };
let admin: { id: string; c: string };
let rid: string, otherRid: string;
let owner: U, manager: U, waiter: U, waiter2: U, chef: U;

async function member(
  restaurantId: string,
  role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF',
): Promise<U> {
  const u = await createTestUser({ name: `T ${role}` });
  const m = await addMember(u.id, restaurantId, role);
  return { id: u.id, c: cookie(u.id), memberId: m.id };
}

const api = (path = '') => `/api/v1/restaurants/${rid}/staff${path}`;

beforeAll(async () => {
  const a = await createTestUser({ platformRole: 'ADMIN' });
  admin = { id: a.id, c: cookie(a.id, 'ADMIN') };
  rid = (await createTestRestaurant(a.id)).id;
  otherRid = (await createTestRestaurant(a.id)).id;
  owner = await member(rid, 'OWNER');
  manager = await member(rid, 'MANAGER');
  waiter = await member(rid, 'WAITER');
  waiter2 = await member(rid, 'WAITER');
  chef = await member(rid, 'CHEF');
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('staff role rules (shared)', () => {
  it('maps who may manage and assign which role', () => {
    expect(assignableRestaurantRoles(null, 'OWNER')).toEqual([
      'MANAGER',
      'WAITER',
      'CHEF',
      'CASHIER',
    ]);
    expect(assignableRestaurantRoles(null, 'MANAGER')).toEqual(['WAITER', 'CHEF', 'CASHIER']);
    expect(assignableRestaurantRoles(null, 'CASHIER')).toEqual([]);
    expect(assignableRestaurantRoles(null, 'WAITER')).toEqual([]);
    expect(assignableRestaurantRoles('ADMIN', undefined)).toEqual([
      'OWNER',
      'MANAGER',
      'WAITER',
      'CHEF',
      'CASHIER',
    ]);
    expect(canManageStaffRole(null, 'OWNER', 'OWNER')).toBe(true); // can edit a co-owner, not create one
    expect(canManageStaffRole(null, 'MANAGER', 'MANAGER')).toBe(false);
  });
});

describe('POST /restaurants/:rid/staff', () => {
  it('owner adds a manager → new account with a temp password, logged', async () => {
    const email = testEmail('mgr');
    const res = await request(app)
      .post(api())
      .set('Cookie', owner.c)
      .send({ name: 'New Manager', email, role: 'MANAGER' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      isNewUser: true,
      member: { email, role: 'MANAGER', isActive: true },
    });
    expect(res.body.data.tempPassword).toMatch(/^.{12}$/);
    expect(res.body.data.member.mustChangePassword).toBe(true);
    const log = await prisma.activityLog.findFirst({
      where: { action: 'staff.create', entityId: res.body.data.member.id },
    });
    expect(log?.restaurantId).toBe(rid);
    expect(log?.actorId).toBe(owner.id);
  });

  it('manager adds a waiter but not a manager or owner', async () => {
    const ok = await request(app)
      .post(api())
      .set('Cookie', manager.c)
      .send({ name: 'Wally', email: testEmail('w'), role: 'WAITER' });
    expect(ok.status).toBe(201);
    for (const role of ['MANAGER', 'OWNER']) {
      const res = await request(app)
        .post(api())
        .set('Cookie', manager.c)
        .send({ name: 'Xavier', email: testEmail('x'), role });
      expect(res.status).toBe(403);
    }
  });

  it('only platform admins may add an owner', async () => {
    const no = await request(app)
      .post(api())
      .set('Cookie', owner.c)
      .send({ name: 'O2', email: testEmail('o2'), role: 'OWNER' });
    expect(no.status).toBe(403);
    const yes = await request(app)
      .post(api())
      .set('Cookie', admin.c)
      .send({ name: 'O2', email: testEmail('o2'), role: 'OWNER' });
    expect(yes.status).toBe(201);
  });

  it('waiters and chefs cannot manage staff', async () => {
    for (const u of [waiter, chef]) {
      const res = await request(app)
        .post(api())
        .set('Cookie', u.c)
        .send({ name: 'Xavier', email: testEmail('x'), role: 'CHEF' });
      expect(res.status).toBe(403);
    }
  });

  it('links an existing restaurant-only account without a password', async () => {
    const other = await member(otherRid, 'WAITER');
    const email = (await prisma.user.findUniqueOrThrow({ where: { id: other.id } })).email;
    const res = await request(app)
      .post(api())
      .set('Cookie', owner.c)
      .send({ name: 'Ignored', email, role: 'CHEF' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      isNewUser: false,
      tempPassword: null,
      member: { userId: other.id },
    });

    // Works at two restaurants → this owner can't rename the account.
    const edit = await request(app)
      .patch(api(`/${res.body.data.member.id}`))
      .set('Cookie', owner.c)
      .send({ name: 'Renamed' });
    expect(edit.status).toBe(409);

    // Adding them again is a conflict that points at the membership.
    const again = await request(app)
      .post(api())
      .set('Cookie', owner.c)
      .send({ name: 'Xavier', email, role: 'CHEF' });
    expect(again.status).toBe(409);
    expect(again.body.error.details).toMatchObject({ memberId: res.body.data.member.id });
  });

  it('refuses Scanzaa team emails', async () => {
    const team = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    const res = await request(app)
      .post(api())
      .set('Cookie', owner.c)
      .send({ name: 'Xavier', email: team.email, role: 'WAITER' });
    expect(res.status).toBe(409);
  });
});

describe('GET /restaurants/:rid/staff', () => {
  it('lists with role filter and search; waiters are refused', async () => {
    const res = await request(app).get(api()).query({ role: 'WAITER' }).set('Cookie', manager.c);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.data.every((m: { role: string }) => m.role === 'WAITER')).toBe(true);
    expect(res.body.meta).toMatchObject({ page: 1 });

    const search = await request(app).get(api()).query({ search: 'T CHEF' }).set('Cookie', owner.c);
    expect(search.body.data.map((m: { id: string }) => m.id)).toContain(chef.memberId);

    expect((await request(app).get(api()).set('Cookie', waiter.c)).status).toBe(403);
  });

  it("isolates tenants: another restaurant's staff is 403, its member ids are 404", async () => {
    const res = await request(app)
      .get(`/api/v1/restaurants/${otherRid}/staff`)
      .set('Cookie', owner.c);
    expect(res.status).toBe(403);
    const foreign = await member(otherRid, 'WAITER');
    const patch = await request(app)
      .patch(api(`/${foreign.memberId}`))
      .set('Cookie', owner.c)
      .send({ role: 'CHEF' });
    expect(patch.status).toBe(404);
  });
});

describe('PATCH / DELETE /restaurants/:rid/staff/:memberId', () => {
  it('manager cannot edit an owner or a manager, and cannot promote to manager', async () => {
    expect(
      (
        await request(app)
          .patch(api(`/${owner.memberId}`))
          .set('Cookie', manager.c)
          .send({ name: 'Xavier' })
      ).status,
    ).toBe(403);
    const m2 = await member(rid, 'MANAGER');
    expect(
      (
        await request(app)
          .patch(api(`/${m2.memberId}`))
          .set('Cookie', manager.c)
          .send({ isActive: false })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(api(`/${chef.memberId}`))
          .set('Cookie', manager.c)
          .send({ role: 'MANAGER' })
      ).status,
    ).toBe(403);
  });

  it('manager edits a waiter (name, phone, role)', async () => {
    const w = await member(rid, 'WAITER');
    const res = await request(app)
      .patch(api(`/${w.memberId}`))
      .set('Cookie', manager.c)
      .send({ name: 'Renamed Waiter', phone: '+91 98765 43210', role: 'CHEF' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Renamed Waiter',
      phone: '+91 98765 43210',
      role: 'CHEF',
    });
  });

  it('no role change or deactivation on yourself', async () => {
    expect(
      (
        await request(app)
          .patch(api(`/${owner.memberId}`))
          .set('Cookie', owner.c)
          .send({ role: 'MANAGER' })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .delete(api(`/${manager.memberId}`))
          .set('Cookie', manager.c)
      ).status,
    ).toBe(400);
  });

  it('keeps at least one active owner', async () => {
    const r = await createTestRestaurant(admin.id);
    const o1 = await member(r.id, 'OWNER');
    const o2 = await member(r.id, 'OWNER');
    const url = (id: string) => `/api/v1/restaurants/${r.id}/staff/${id}`;

    // o1 removes co-owner o2 → fine.
    expect((await request(app).delete(url(o2.memberId)).set('Cookie', o1.c)).status).toBe(200);
    // Admin can't demote or remove the last active owner.
    const demote = await request(app)
      .patch(url(o1.memberId))
      .set('Cookie', admin.c)
      .send({ role: 'MANAGER' });
    expect(demote.status).toBe(409);
    expect((await request(app).delete(url(o1.memberId)).set('Cookie', admin.c)).status).toBe(409);
  });

  it('a deactivated member loses access; DELETE is logged', async () => {
    const w = await member(rid, 'WAITER');
    expect((await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', w.c)).status).toBe(
      200,
    );
    const res = await request(app)
      .delete(api(`/${w.memberId}`))
      .set('Cookie', manager.c);
    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
    expect((await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', w.c)).status).toBe(
      403,
    );
    expect(
      await prisma.activityLog.count({
        where: { action: 'staff.deactivate', entityId: w.memberId },
      }),
    ).toBe(1);
  });
});

describe('GET /restaurants/:rid/staff/:memberId/stats', () => {
  beforeAll(async () => {
    const table = await prisma.table.create({
      data: { restaurantId: rid, label: 'S1', qrToken: `t-${Date.now()}-${Math.random()}` },
    });
    const session = await prisma.tableSession.create({
      data: { restaurantId: rid, tableId: table.id },
    });
    const now = Date.now();
    const min = 60_000;
    const day = 24 * 60 * min;
    // A time safely inside "today" (IST): halfway between IST midnight and now.
    const todayStart = startOfIstDay().getTime();
    const t = todayStart + Math.floor((now - todayStart) / 2);
    let n = 9000;
    const order = (o: {
      createdAt: number;
      status?: 'PLACED' | 'SERVED' | 'CANCELLED';
      totalPaise: number;
      servedAfterMin?: number;
      waiterId?: string;
    }) =>
      prisma.order.create({
        data: {
          restaurantId: rid,
          sessionId: session.id,
          orderDate: new Date(o.createdAt),
          orderNumber: n++,
          status: o.status ?? 'PLACED',
          source: 'WAITER',
          waiterId: o.waiterId ?? waiter.id,
          subtotalPaise: o.totalPaise,
          taxPaise: 0,
          totalPaise: o.totalPaise,
          createdAt: new Date(o.createdAt),
          ...(o.servedAfterMin !== undefined
            ? {
                servedById: o.waiterId ?? waiter.id,
                servedAt: new Date(o.createdAt + o.servedAfterMin * min),
              }
            : {}),
        },
      });
    // Today: 2 taken (₹100 + ₹200, both served by the waiter in 10 and 20 min) + 1 cancelled.
    // The served-at times must not be in the future, so they come from orders placed before t.
    await order({
      createdAt: t - 30 * min,
      totalPaise: 10000,
      status: 'SERVED',
      servedAfterMin: 10,
    });
    await order({
      createdAt: t - 40 * min,
      totalPaise: 20000,
      status: 'SERVED',
      servedAfterMin: 20,
    });
    await order({ createdAt: t, totalPaise: 5000, status: 'CANCELLED' });
    // 10 days ago: 1 more taken + served in 30 min (only in the 30d range).
    await order({
      createdAt: now - 10 * day,
      totalPaise: 40000,
      status: 'SERVED',
      servedAfterMin: 30,
    });
    // Another waiter's order: never counted for `waiter`.
    await order({ createdAt: t, totalPaise: 99900, waiterId: waiter2.id });
  });

  it("returns the waiter's own stats for today and 30d", async () => {
    // Orders placed just after IST midnight could fall before "today" — skip the exact checks then.
    const today = await request(app)
      .get(api(`/${waiter.memberId}/stats`))
      .set('Cookie', waiter.c);
    expect(today.status).toBe(200);
    const d = today.body.data;
    expect(d).toMatchObject({ memberId: waiter.memberId, userId: waiter.id, range: 'today' });
    expect(new Date(d.from).getTime()).toBe(startOfIstDay().getTime());

    const month = await request(app)
      .get(api(`/${waiter.memberId}/stats`))
      .query({ range: '30d' })
      .set('Cookie', waiter.c);
    expect(month.status).toBe(200);
    expect(month.body.data).toMatchObject({
      ordersTaken: 3,
      ordersCancelled: 1,
      takenValuePaise: 70000,
      ordersServed: 3,
      avgServeMinutes: 20,
    });
    // "today" holds at most the 2 today orders (fewer only if the test runs within ~40 min of IST midnight).
    expect(d.ordersTaken).toBeLessThan(month.body.data.ordersTaken);
    expect(d.ordersTaken).toBeLessThanOrEqual(2);
  });

  it('a waiter cannot read another waiter; a manager can', async () => {
    expect(
      (
        await request(app)
          .get(api(`/${waiter2.memberId}/stats`))
          .set('Cookie', waiter.c)
      ).status,
    ).toBe(403);
    const res = await request(app)
      .get(api(`/${waiter2.memberId}/stats`))
      .query({ range: '7d' })
      .set('Cookie', manager.c);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      ordersTaken: 1,
      takenValuePaise: 99900,
      ordersServed: 0,
      avgServeMinutes: null,
    });
  });

  it('chefs have no stats access; bad range is a 400', async () => {
    expect(
      (
        await request(app)
          .get(api(`/${chef.memberId}/stats`))
          .set('Cookie', chef.c)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(api(`/${waiter.memberId}/stats`))
          .query({ range: '1y' })
          .set('Cookie', manager.c)
      ).status,
    ).toBe(400);
  });
});

describe('changing a staff member’s sign-in email (2026-12-24)', () => {
  const patch = (c: string, memberId: string, body: object) =>
    request(app)
      .patch(api(`/${memberId}`))
      .set('Cookie', c)
      .send(body);

  it('the owner and the Scanzaa team may change it; the manager may not', async () => {
    const newEmail = testEmail('renamed');
    expect((await patch(manager.c, chef.memberId, { email: testEmail('x') })).status).toBe(403);
    const res = await patch(owner.c, chef.memberId, { email: newEmail.toUpperCase() });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(newEmail);
    const byAdmin = await patch(admin.c, chef.memberId, { email: testEmail('again') });
    expect(byAdmin.status).toBe(200);
    const log = await prisma.activityLog.findFirst({
      where: { action: 'staff.update', entityId: chef.memberId },
      orderBy: { createdAt: 'desc' },
    });
    expect(JSON.stringify(log?.meta)).toContain(newEmail);
  });

  it('their open sessions end; an email used by someone else is refused', async () => {
    await prisma.refreshToken.create({
      data: {
        userId: waiter2.id,
        tokenHash: `t-${waiter2.id}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    expect((await patch(owner.c, waiter2.memberId, { email: testEmail('w2') })).status).toBe(200);
    expect(await prisma.refreshToken.count({ where: { userId: waiter2.id } })).toBe(0);
    const taken = await prisma.user.findUniqueOrThrow({ where: { id: manager.id } });
    const clash = await patch(owner.c, waiter2.memberId, { email: taken.email });
    expect(clash.status).toBe(409);
  });
});

describe('resetting a staff member’s password (2026-12-25)', () => {
  const reset = (c: string, memberId: string, restaurantId = rid) =>
    request(app)
      .post(`/api/v1/restaurants/${restaurantId}/staff/${memberId}/reset-password`)
      .set('Cookie', c);

  it('gives a new temporary password that works, ends old sessions and is logged', async () => {
    const w = await member(rid, 'WAITER');
    await prisma.refreshToken.create({
      data: { userId: w.id, tokenHash: `r-${w.id}`, expiresAt: new Date(Date.now() + 60_000) },
    });
    const res = await reset(owner.c, w.memberId);
    expect(res.status).toBe(200);
    expect(res.body.data.tempPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(res.body.data.member).toMatchObject({ id: w.memberId, mustChangePassword: true });
    expect(await prisma.refreshToken.count({ where: { userId: w.id } })).toBe(0);

    const { slug } = await prisma.restaurant.findUniqueOrThrow({ where: { id: rid } });
    const { email } = await prisma.user.findUniqueOrThrow({ where: { id: w.id } });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: res.body.data.tempPassword, restaurant: slug });
    expect(login.status).toBe(200);
    expect(login.body.data.mustChangePassword).toBe(true);

    const log = await prisma.activityLog.findFirst({
      where: { action: 'staff.resetPassword', entityId: w.memberId },
    });
    expect(log?.actorId).toBe(owner.id);
    expect(JSON.stringify(log?.meta)).not.toContain(res.body.data.tempPassword);
  });

  it('follows who-can-edit-whom: managers reset crew, not owners; nobody resets themselves', async () => {
    const c = await member(rid, 'CHEF');
    expect((await reset(manager.c, c.memberId)).status).toBe(200);
    expect((await reset(manager.c, owner.memberId)).status).toBe(403);
    expect((await reset(waiter.c, c.memberId)).status).toBe(403);
    expect((await reset(owner.c, owner.memberId)).status).toBe(400);
    expect((await reset(admin.c, owner.memberId)).status).toBe(200);
  });

  it('another restaurant’s member is a 404; a shared account only the Scanzaa team can reset', async () => {
    const outsider = await member(otherRid, 'WAITER');
    expect((await reset(owner.c, outsider.memberId)).status).toBe(404);

    const shared = await member(rid, 'WAITER');
    await addMember(shared.id, otherRid, 'WAITER');
    expect((await reset(owner.c, shared.memberId)).status).toBe(409);
    expect((await reset(admin.c, shared.memberId)).status).toBe(200);
  });

  it('a deactivated member must be activated first', async () => {
    const d = await member(rid, 'CHEF');
    await prisma.restaurantMember.update({ where: { id: d.memberId }, data: { isActive: false } });
    expect((await reset(owner.c, d.memberId)).status).toBe(409);
  });
});
