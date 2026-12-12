import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_REUSE_GRACE_MS } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { hashRefreshToken } from '../src/lib/tokens';
import { cleanupTestData, createTestUser, getCookies, TEST_PASSWORD } from './helpers';

const app = createApp();
const api = (path: string) => `/api/v1/auth${path}`;

async function loginAs(email: string, password = TEST_PASSWORD) {
  const res = await request(app).post(api('/login')).send({ email, password });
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
    email = (await createTestUser()).email;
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
    expect(res.body.data).toMatchObject({ email, platformRole: null, memberships: [] });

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
    const target = (await createTestUser()).email;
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
    const user = await createTestUser();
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
    const user = await createTestUser();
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
    const user = await createTestUser();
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
    const user = await createTestUser();
    const { rt } = await loginAs(user.email);
    const res = await request(app).post(api('/logout')).set('Cookie', `${REFRESH_COOKIE}=${rt}`);
    expect(res.status).toBe(200);
    expect(getCookies(res)[ACCESS_COOKIE]?.value).toBe('');
    expect((await refreshWith(rt)).status).toBe(401);
  });

  it('change-password checks the current password, revokes sessions, accepts the new one', async () => {
    const user = await createTestUser();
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
