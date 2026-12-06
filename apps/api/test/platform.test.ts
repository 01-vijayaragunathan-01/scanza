import type { PlatformRole } from '@renza/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { cleanupTestData, createTestUser, testEmail } from './helpers';

const app = createApp();
const as = (userId: string, platformRole: PlatformRole | null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole })}`;

let sa: { id: string; cookie: string };
let admin: { id: string; cookie: string };
let sales1: { id: string; cookie: string };
let sales2: { id: string; cookie: string };
let staffOnly: { id: string; cookie: string };

beforeAll(async () => {
  const mk = async (role: PlatformRole | null) => {
    const u = await createTestUser(role ? { platformRole: role } : {});
    return { id: u.id, cookie: as(u.id, role) };
  };
  sa = await mk('SUPER_ADMIN');
  admin = await mk('ADMIN');
  sales1 = await mk('SALES_EXECUTIVE');
  sales2 = await mk('SALES_EXECUTIVE');
  staffOnly = await mk(null);
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('/platform/users (Super Admin only)', () => {
  let createdId = '';
  let createdEmail = '';
  let tempPassword = '';

  it('is forbidden for ADMIN', async () => {
    const res = await request(app).get('/api/v1/platform/users').set('Cookie', admin.cookie);
    expect(res.status).toBe(403);
  });

  it('creates an ADMIN with a one-time temp password and logs it', async () => {
    createdEmail = testEmail('admin');
    const res = await request(app)
      .post('/api/v1/platform/users')
      .set('Cookie', sa.cookie)
      .send({ name: 'New Admin', email: createdEmail, platformRole: 'ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      email: createdEmail,
      platformRole: 'ADMIN',
      mustChangePassword: true,
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.tempPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    createdId = res.body.data.user.id;
    tempPassword = res.body.data.tempPassword;

    const log = await prisma.activityLog.findFirst({
      where: { action: 'user.create', entityId: createdId },
    });
    expect(log?.actorId).toBe(sa.id);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: createdEmail, password: tempPassword });
    expect(login.status).toBe(200);
    expect(login.body.data.mustChangePassword).toBe(true);
  });

  it('rejects a duplicate email and a SUPER_ADMIN role', async () => {
    const dup = await request(app)
      .post('/api/v1/platform/users')
      .set('Cookie', sa.cookie)
      .send({ name: 'Dup', email: createdEmail, platformRole: 'ADMIN' });
    expect(dup.status).toBe(409);
    const su = await request(app)
      .post('/api/v1/platform/users')
      .set('Cookie', sa.cookie)
      .send({ name: 'Nope', email: testEmail('su'), platformRole: 'SUPER_ADMIN' });
    expect(su.status).toBe(400);
  });

  it('lists with search and pagination meta', async () => {
    const res = await request(app)
      .get('/api/v1/platform/users')
      .query({ search: createdEmail, limit: 5 })
      .set('Cookie', sa.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 5, total: 1, totalPages: 1 });
  });

  it('deactivating signs the user out and blocks login', async () => {
    const res = await request(app)
      .patch(`/api/v1/platform/users/${createdId}`)
      .set('Cookie', sa.cookie)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(await prisma.refreshToken.count({ where: { userId: createdId } })).toBe(0);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: createdEmail, password: tempPassword });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('reset-password issues a new temp password', async () => {
    await request(app)
      .patch(`/api/v1/platform/users/${createdId}`)
      .set('Cookie', sa.cookie)
      .send({ isActive: true });
    const res = await request(app)
      .post(`/api/v1/platform/users/${createdId}/reset-password`)
      .set('Cookie', sa.cookie);
    expect(res.status).toBe(200);
    const fresh = res.body.data.tempPassword as string;
    expect(fresh).not.toBe(tempPassword);
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: createdEmail, password: tempPassword });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: createdEmail, password: fresh });
    expect(newLogin.status).toBe(200);
  });

  it('cannot delete or deactivate yourself', async () => {
    const del = await request(app)
      .delete(`/api/v1/platform/users/${sa.id}`)
      .set('Cookie', sa.cookie);
    expect(del.status).toBe(400);
    const off = await request(app)
      .patch(`/api/v1/platform/users/${sa.id}`)
      .set('Cookie', sa.cookie)
      .send({ isActive: false });
    expect(off.status).toBe(400);
  });

  it('soft-deletes another user', async () => {
    const del = await request(app)
      .delete(`/api/v1/platform/users/${createdId}`)
      .set('Cookie', sa.cookie);
    expect(del.status).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: createdId } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.isActive).toBe(false);
    const get = await request(app)
      .get(`/api/v1/platform/users/${createdId}`)
      .set('Cookie', sa.cookie);
    expect(get.status).toBe(404);
  });
});

describe('/platform/activity', () => {
  it('ADMIN only sees their own actions, even when asking for someone else', async () => {
    // give the admin one action of their own
    await request(app)
      .post('/api/v1/leads')
      .set('Cookie', admin.cookie)
      .send({
        restaurantName: 'Admin Lead',
        contactName: 'Asha',
        phone: '+91 90000 00001',
        assignedToId: sales1.id,
      });

    const res = await request(app)
      .get('/api/v1/platform/activity')
      .query({ actorId: sa.id, limit: 100 })
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const a of res.body.data as { actor: { id: string } }[]) expect(a.actor.id).toBe(admin.id);
  });

  it('SUPER_ADMIN filters by actor and action prefix', async () => {
    const res = await request(app)
      .get('/api/v1/platform/activity')
      .query({ actorId: sa.id, action: 'user.' })
      .set('Cookie', sa.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const a of res.body.data as { action: string; actor: { id: string } }[]) {
      expect(a.action.startsWith('user.')).toBe(true);
      expect(a.actor.id).toBe(sa.id);
    }
  });

  it('is forbidden for sales executives', async () => {
    const res = await request(app).get('/api/v1/platform/activity').set('Cookie', sales1.cookie);
    expect(res.status).toBe(403);
  });
});

describe('/leads', () => {
  let leadId = '';

  it('a sales exec always creates leads for themselves', async () => {
    const res = await request(app).post('/api/v1/leads').set('Cookie', sales1.cookie).send({
      restaurantName: 'Café Mocha & Co',
      contactName: 'Ravi Kumar',
      phone: '+91 98765 43210',
      email: 'ravi@example.com',
      city: 'Pune',
      assignedToId: sales2.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.assignedTo.id).toBe(sales1.id);
    leadId = res.body.data.id;
  });

  it('another sales exec cannot see or edit it', async () => {
    const list = await request(app)
      .get('/api/v1/leads')
      .query({ limit: 100 })
      .set('Cookie', sales2.cookie);
    expect((list.body.data as { id: string }[]).some((l) => l.id === leadId)).toBe(false);
    expect(
      (await request(app).get(`/api/v1/leads/${leadId}`).set('Cookie', sales2.cookie)).status,
    ).toBe(404);
    const patch = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Cookie', sales2.cookie)
      .send({ status: 'LOST' });
    expect(patch.status).toBe(404);
  });

  it('the owner can update status but not reassign', async () => {
    const ok = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Cookie', sales1.cookie)
      .send({ status: 'DEMO' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('DEMO');
    const reassign = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Cookie', sales1.cookie)
      .send({ assignedToId: sales2.id });
    expect(reassign.status).toBe(403);
  });

  it('admins see all leads, must assign to an active sales exec, and can reassign', async () => {
    const list = await request(app)
      .get('/api/v1/leads')
      .query({ assignedToId: sales1.id })
      .set('Cookie', admin.cookie);
    expect((list.body.data as { id: string }[]).some((l) => l.id === leadId)).toBe(true);

    const noAssignee = await request(app)
      .post('/api/v1/leads')
      .set('Cookie', admin.cookie)
      .send({ restaurantName: 'X', contactName: 'Xavier', phone: '+91 90000 00002' });
    expect(noAssignee.status).toBe(400);
    const badAssignee = await request(app)
      .post('/api/v1/leads')
      .set('Cookie', admin.cookie)
      .send({
        restaurantName: 'Xy',
        contactName: 'Xavier',
        phone: '+91 90000 00002',
        assignedToId: admin.id,
      });
    expect(badAssignee.status).toBe(400);

    const reassign = await request(app)
      .patch(`/api/v1/leads/${leadId}`)
      .set('Cookie', admin.cookie)
      .send({ assignedToId: sales2.id });
    expect(reassign.status).toBe(200);
    expect(reassign.body.data.assignedTo.id).toBe(sales2.id);
  });

  it('convert returns wizard pre-fill for admins only and creates nothing', async () => {
    const forbidden = await request(app)
      .post(`/api/v1/leads/${leadId}/convert`)
      .set('Cookie', sales2.cookie);
    expect(forbidden.status).toBe(403);

    const before = await prisma.restaurant.count();
    const res = await request(app)
      .post(`/api/v1/leads/${leadId}/convert`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      leadId,
      name: 'Café Mocha & Co',
      suggestedSlug: 'cafe-mocha-and-co',
      phone: '+91 98765 43210',
      address: 'Pune',
      owner: { name: 'Ravi Kumar', email: 'ravi@example.com', phone: '+91 98765 43210' },
    });
    expect(await prisma.restaurant.count()).toBe(before);
  });

  it('restaurant-only users cannot use leads', async () => {
    const res = await request(app).get('/api/v1/leads').set('Cookie', staffOnly.cookie);
    expect(res.status).toBe(403);
  });
});
