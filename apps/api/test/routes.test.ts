import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { signAccessToken } from '../src/lib/tokens';
import { MOUNTS } from '../src/routes';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/**
 * Route policy (SCANZAA.md Rules 8, 14 and Prompt 20): read every route's middleware chain from the routers and
 * check it, then call every route as a stranger and as another restaurant's owner. A new route that forgets
 * validation, sign-in, a guard or (public) a rate limit fails here.
 */

type Layer = {
  name: string;
  route?: { path: string; methods: Record<string, boolean>; stack: { name: string }[] };
};
type RouteInfo = { method: string; path: string; chain: string[] };

function collectRoutes(): RouteInfo[] {
  const out: RouteInfo[] = [];
  for (const [mount, router] of MOUNTS) {
    const before: string[] = []; // router-level .use() middleware seen so far
    for (const layer of (router as unknown as { stack: Layer[] }).stack) {
      if (!layer.route) {
        before.push(layer.name);
        continue;
      }
      const path = `${mount}${layer.route.path === '/' ? '' : layer.route.path}`;
      for (const method of Object.keys(layer.route.methods)) {
        out.push({
          method: method.toUpperCase(),
          path,
          chain: [...before, ...layer.route.stack.map((s) => s.name)],
        });
      }
    }
  }
  return out;
}

const ROUTES = collectRoutes();
const key = (r: RouteInfo) => `${r.method} ${r.path}`;

/** Work from the refresh cookie alone (the access token may have expired): no sign-in middleware. */
const COOKIE_ONLY = new Set(['POST /auth/refresh', 'POST /auth/logout']);
/** No sign-in by design. */
const isPublic = (r: RouteInfo) =>
  r.path.startsWith('/public/') ||
  r.path === '/health' ||
  key(r) === 'POST /auth/login' ||
  COOKIE_ONLY.has(key(r));
/** Signed-in, but about the user themself: no role or permission to check. */
const SELF_SERVICE = new Set(['GET /auth/me', 'POST /auth/change-password']);
/** Nothing to validate: no params, query or body. */
const NO_INPUT = new Set([
  'GET /health',
  'GET /auth/me',
  'POST /auth/refresh',
  'POST /auth/logout',
  'GET /platform/overview',
  'GET /leads/assignees',
]);
const GUARDS = ['requirePermission', 'requirePlatformRole', 'requireRestaurantRole'];

describe('route policy (static)', () => {
  it('finds the routes', () => {
    if (process.env.PRINT_ROUTES) {
      for (const r of ROUTES) console.log(key(r).padEnd(60), r.chain.join(' > '));
    }
    expect(ROUTES.length).toBeGreaterThan(50);
  });

  it('every route validates its input', () => {
    const missing = ROUTES.filter(
      (r) =>
        !NO_INPUT.has(key(r)) && !r.chain.some((n) => n === 'validate' || n === 'validateParams'),
    );
    expect(missing.map(key)).toEqual([]);
  });

  it('bodies and queries are checked only after the guards (strangers get 401/403, not 400)', () => {
    const early = ROUTES.filter((r) => {
      const lastGuard = Math.max(
        r.chain.indexOf('authenticate'),
        ...GUARDS.map((g) => r.chain.lastIndexOf(g)),
      );
      // Uploads take the restaurant id from ?restaurantId=, which must be read before the membership check.
      if (key(r) === 'POST /uploads/image' || key(r) === 'POST /uploads/document') return false;
      return r.chain.some((n, i) => n === 'validate' && i < lastGuard);
    });
    expect(early.map(key)).toEqual([]);
  });

  it('every non-public route signs in first and checks a role or permission', () => {
    const noAuth = ROUTES.filter((r) => !isPublic(r) && !r.chain.includes('authenticate'));
    expect(noAuth.map(key)).toEqual([]);
    const noGuard = ROUTES.filter(
      (r) => !isPublic(r) && !SELF_SERVICE.has(key(r)) && !r.chain.some((n) => GUARDS.includes(n)),
    );
    expect(noGuard.map(key)).toEqual([]);
    // Rule 14 order: authenticate → role → permission.
    const misordered = ROUTES.filter((r) => {
      const a = r.chain.indexOf('authenticate');
      const role = r.chain.indexOf('requireRestaurantRole');
      const perm = r.chain.indexOf('requirePermission');
      return (
        (a >= 0 && r.chain.some((n, i) => GUARDS.includes(n) && i < a)) ||
        (role >= 0 && perm >= 0 && perm < role)
      );
    });
    expect(misordered.map(key)).toEqual([]);
  });

  it('every restaurant route checks membership (or is for the Scanzaa team only)', () => {
    const scoped = ROUTES.filter((r) => r.path.includes('/restaurants/:rid'));
    const unchecked = scoped.filter(
      (r) => !r.chain.includes('requireRestaurantRole') && !PLATFORM_ONLY.has(key(r)),
    );
    expect(unchecked.map(key)).toEqual([]);
  });

  it('every public route has its own rate limit (on top of the global one)', () => {
    const open = ROUTES.filter((r) => isPublic(r) && r.path !== '/health');
    // The refresh/logout cookie is 256 random bits: nothing to guess; the global limit covers them.
    const unlimited = open.filter(
      (r) => !r.chain.includes('rateLimit') && !COOKIE_ONLY.has(key(r)),
    );
    expect(unlimited.map(key)).toEqual([]);
  });
});

/** Restaurant routes only the Scanzaa team may call (the permission is platform-only). */
const PLATFORM_ONLY = new Set(['PATCH /restaurants/:rid/status', 'DELETE /restaurants/:rid']);

// ---------- behaviour ----------

const app = createApp();
const FAKE_ID = 'cmfakeid000000000000000a';
const concrete = (path: string, rid: string) =>
  `/api/v1${path
    .replace(':rid', rid)
    .replace(':slug', 'no-such-restaurant')
    .replace(/:[A-Za-z]+/g, FAKE_ID)}`;
const call = (r: RouteInfo, url: string) => {
  const m = r.method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete';
  return request(app)[m](url).send({});
};

let restaurantA = '';
let ownerOfB = '';

beforeAll(async () => {
  const admin = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  restaurantA = (await createTestRestaurant(admin.id)).id;
  const b = await createTestRestaurant(admin.id);
  const owner = await createTestUser();
  await addMember(owner.id, b.id, 'OWNER');
  ownerOfB = signAccessToken({ userId: owner.id, platformRole: null });
});
afterAll(cleanupTestData);

describe('route policy (calls)', () => {
  it('every non-public route answers 401 without a session', async () => {
    const wrong: string[] = [];
    for (const r of ROUTES.filter((x) => !isPublic(x))) {
      const res = await call(r, concrete(r.path, restaurantA));
      if (res.status !== 401) wrong.push(`${key(r)} → ${res.status}`);
    }
    expect(wrong).toEqual([]);
  });

  it("another restaurant's owner gets 403 on every route of restaurant A", async () => {
    const wrong: string[] = [];
    for (const r of ROUTES.filter((x) => x.path.includes('/restaurants/:rid'))) {
      const res = await call(r, concrete(r.path, restaurantA)).set(
        'Cookie',
        `${ACCESS_COOKIE}=${ownerOfB}`,
      );
      if (res.status !== 403) wrong.push(`${key(r)} → ${res.status}`);
    }
    expect(wrong).toEqual([]);
  });
});
