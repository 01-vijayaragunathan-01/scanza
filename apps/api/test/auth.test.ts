import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_REUSE_GRACE_MS } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { hashRefreshToken } from '../src/lib/tokens';
import {
  addMember,
  cleanupTestData,
  createTestRestaurant,
  createTestUser,
  getCookies,
  TEST_PASSWORD,
} from './helpers';

const app = createApp();
const api = (path: string) => `/api/v1/auth${path}`;

/** Signs in; `restaurant` = the slug of the restaurant website (staff). */
async function loginAs(email: string, password = TEST_PASSWORD, restaurant?: string) {
  const res = await request(app)
    .post(api('/login'))
    .send({ email, password, ...(restaurant ? { restaurant } : {}) });
  const cookies = getCookies(res);
  return { res, at: cookies[ACCESS_COOKIE]?.value ?? '', rt: cookies[REFRESH_COOKIE]?.value ?? '' };
}

const refreshWith = (rt: string) =>
  request(app).post(api('/refresh')).set('Cookie', `${REFRESH_COOKIE}=${rt}`);

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('POST /auth/login', () => {
  let email: string;
  beforeAll(async () => {
    email = (await createTestUser({ platformRole: 'SALES_EXECUTIVE' })).email;
  });

  it('rejects a wrong password and an unknown email the same way', async () => {
    const wrong = await request(app).post(api('/login')).send({ email, password: 'nope-nope' });
    const unknown = await request(app)
      .post(api('/login'))
      .send({ email: 'nobody@test.scanzaa.local', password: 'nope-nope' });
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ success: false, error: { code: 'INVALID_CREDENTIALS' } });
    }
  });

  it('validates the body', async () => {
    const res = await request(app)
      .post(api('/login'))
      .send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('sets httpOnly access + refresh cookies, returns me, updates lastLoginAt', async () => {
    const { res, at, rt } = await loginAs(email.toUpperCase());
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      email,
      platformRole: 'SALES_EXECUTIVE',
      memberships: [],
      site: null,
    });

    const cookies = getCookies(res);
    expect(at).not.toBe('');
    expect(rt).not.toBe('');
    expect(cookies[ACCESS_COOKIE]?.attrs).toMatch(/HttpOnly/);
    expect(cookies[ACCESS_COOKIE]?.attrs).toMatch(/SameSite=Lax/);
    expect(cookies[REFRESH_COOKIE]?.attrs).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookies[REFRESH_COOKIE]?.attrs).toMatch(/HttpOnly/);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.lastLoginAt).not.toBeNull();
    expect(
      await prisma.activityLog.count({ where: { actorId: user.id, action: 'auth.login' } }),
    ).toBe(1);

    const me = await request(app).get(api('/me')).set('Cookie', `${ACCESS_COOKIE}=${at}`);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(user.id);
  });

  it('GET /me without a cookie is 401', async () => {
    const res = await request(app).get(api('/me'));
    expect(res.status).toBe(401);
  });

  it('rate limits to 5 attempts per minute per IP + email', async () => {
    const target = (await createTestUser({ platformRole: 'SALES_EXECUTIVE' })).email;
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app)
        .post(api('/login'))
        .send({ email: target, password: 'wrong-pass' });
      codes.push(res.status);
    }
    expect(codes.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(codes[5]).toBe(429);
  });
});

describe('POST /auth/refresh — rotation and reuse detection', () => {
  it('rotates the refresh token and revokes the old one', async () => {
    const user = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    const { rt } = await loginAs(user.email);

    const res = await refreshWith(rt);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ rotated: true });
    const next = getCookies(res);
    expect(next[REFRESH_COOKIE]?.value).toBeTruthy();
    expect(next[REFRESH_COOKIE]?.value).not.toBe(rt);
    expect(next[ACCESS_COOKIE]?.value).toBeTruthy();

    const old = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(rt) },
    });
    expect(old.revokedAt).not.toBeNull();

    // the new token works
    const again = await refreshWith(next[REFRESH_COOKIE]!.value);
    expect(again.status).toBe(200);
    expect(again.body.data.rotated).toBe(true);
  });

  it('treats an immediate replay as a benign race (no new cookies, nothing revoked)', async () => {
    const user = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    const { rt } = await loginAs(user.email);
    const first = await refreshWith(rt);
    const newRt = getCookies(first)[REFRESH_COOKIE]!.value;

    // stamp the rotation as "just now" so slow networks can't push the replay past the grace window
    await prisma.refreshToken.update({
      where: { tokenHash: hashRefreshToken(rt) },
      data: { revokedAt: new Date() },
    });
    const replay = await refreshWith(rt);
    expect(replay.status).toBe(200);
    expect(replay.body.data).toEqual({ rotated: false });
    expect(getCookies(replay)[REFRESH_COOKIE]).toBeUndefined();

    expect((await refreshWith(newRt)).status).toBe(200);
  });

  it('revokes every session when an old token is reused after the grace window', async () => {
    const user = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    const { rt } = await loginAs(user.email);
    const first = await refreshWith(rt);
    const newRt = getCookies(first)[REFRESH_COOKIE]!.value;

    // pretend the rotation happened longer ago than the grace window
    await prisma.refreshToken.update({
      where: { tokenHash: hashRefreshToken(rt) },
      data: { revokedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 5_000) },
    });

    const reuse = await refreshWith(rt);
    expect(reuse.status).toBe(401);
    expect(await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } })).toBe(
      0,
    );
    expect((await refreshWith(newRt)).status).toBe(401);
    expect(
      await prisma.activityLog.count({ where: { actorId: user.id, action: 'auth.refreshReuse' } }),
    ).toBe(1);
  });

  it('rejects a missing or unknown token', async () => {
    expect((await request(app).post(api('/refresh'))).status).toBe(401);
    expect((await refreshWith('not-a-real-token')).status).toBe(401);
  });
});

describe('logout and change-password', () => {
  it('logout revokes the refresh token and clears cookies', async () => {
    const user = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    const { rt } = await loginAs(user.email);
    const res = await request(app).post(api('/logout')).set('Cookie', `${REFRESH_COOKIE}=${rt}`);
    expect(res.status).toBe(200);
    expect(getCookies(res)[ACCESS_COOKIE]?.value).toBe('');
    expect((await refreshWith(rt)).status).toBe(401);
  });

  it('change-password checks the current password, revokes sessions, accepts the new one', async () => {
    const user = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });
    const { at, rt } = await loginAs(user.email);
    const cookie = `${ACCESS_COOKIE}=${at}`;

    const bad = await request(app)
      .post(api('/change-password'))
      .set('Cookie', cookie)
      .send({ currentPassword: 'wrong-pass', newPassword: 'Another-pass-456' });
    expect(bad.status).toBe(400);

    const good = await request(app)
      .post(api('/change-password'))
      .set('Cookie', cookie)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'Another-pass-456' });
    expect(good.status).toBe(200);
    expect(getCookies(good)[REFRESH_COOKIE]?.value).toBeTruthy();

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.mustChangePassword).toBe(false);
    expect((await refreshWith(rt)).status).toBe(401);
    expect((await loginAs(user.email, 'Another-pass-456')).res.status).toBe(200);
  });
});

describe('where each account signs in (2026-12-24)', () => {
  let a: { id: string; slug: string }, b: { id: string; slug: string };
  let owner: { id: string; email: string };
  beforeAll(async () => {
    const sa = await createTestUser({ platformRole: 'SUPER_ADMIN' });
    const ra = await createTestRestaurant(sa.id);
    const rb = await createTestRestaurant(sa.id);
    a = { id: ra.id, slug: ra.slug };
    b = { id: rb.id, slug: rb.slug };
    owner = await createTestUser();
    await addMember(owner.id, a.id, 'OWNER');
  });

  it('restaurant staff are refused on the Scanzaa app and told their website', async () => {
    const { res } = await loginAs(owner.email);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('USE_RESTAURANT_SITE');
    expect(res.body.error.message).toContain(`${a.slug}.`);
    expect(res.body.error.message).toContain('/staff');
    expect(getCookies(res)[ACCESS_COOKIE]).toBeUndefined();
  });

  it('on their own restaurant website they sign in, tied to that restaurant', async () => {
    const { res, at, rt } = await loginAs(owner.email, TEST_PASSWORD, a.slug.toUpperCase());
    expect(res.status).toBe(200);
    expect(res.body.data.site).toMatchObject({ restaurantId: a.id, slug: a.slug });
    const row = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(rt) },
    });
    expect(row?.restaurantId).toBe(a.id);
    // GET /me keeps the tie; a refresh keeps it too
    const me = await request(app).get(api('/me')).set('Cookie', `${ACCESS_COOKIE}=${at}`);
    expect(me.body.data.site.restaurantId).toBe(a.id);
    const refreshed = await refreshWith(rt);
    expect(refreshed.status).toBe(200);
    const next = getCookies(refreshed)[REFRESH_COOKIE]!.value;
    const nextRow = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(next) },
    });
    expect(nextRow?.restaurantId).toBe(a.id);
  });

  it('another restaurant’s website refuses them; their session only opens their restaurant', async () => {
    await addMember(owner.id, b.id, 'MANAGER');
    const elsewhere = await loginAs(owner.email, TEST_PASSWORD, 'no-such-restaurant');
    expect(elsewhere.res.status).toBe(403);
    expect(elsewhere.res.body.error.code).toBe('NOT_THIS_RESTAURANT');
    // Signed in on A's site, the session can't open B even though they also work there.
    const { at } = await loginAs(owner.email, TEST_PASSWORD, a.slug);
    const cookie = `${ACCESS_COOKIE}=${at}`;
    expect(
      (await request(app).get(`/api/v1/restaurants/${a.id}`).set('Cookie', cookie)).status,
    ).toBe(200);
    const other = await request(app).get(`/api/v1/restaurants/${b.id}`).set('Cookie', cookie);
    expect(other.status).toBe(403);
  });

  it('the Scanzaa team is refused on a restaurant website', async () => {
    const admin = await createTestUser({ platformRole: 'ADMIN' });
    const { res } = await loginAs(admin.email, TEST_PASSWORD, a.slug);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('USE_SCANZAA_APP');
  });

  it('an old staff session that is not tied to a restaurant must sign in again on the website', async () => {
    const waiter = await createTestUser();
    await addMember(waiter.id, a.id, 'WAITER');
    const token = 'old-session-token';
    await prisma.refreshToken.create({
      data: {
        userId: waiter.id,
        tokenHash: hashRefreshToken(token),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const res = await refreshWith(token);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('USE_RESTAURANT_SITE');
  });

  it('the staff sign-in page gets the restaurant’s name, drafts included', async () => {
    await prisma.restaurant.update({ where: { id: a.id }, data: { status: 'DRAFT' } });
    const res = await request(app).get(`/api/v1/public/restaurants/${a.slug}/staff`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(['logoUrl', 'name', 'slug']);
    expect((await request(app).get('/api/v1/public/restaurants/no-such-place/staff')).status).toBe(
      404,
    );
  });
});
