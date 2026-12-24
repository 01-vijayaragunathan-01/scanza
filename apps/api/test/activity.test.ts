import {
  activityChanges,
  activityDetails,
  activitySubject,
  DEFAULT_THEME_PRESET,
  diffChanges,
  siteOf,
  THEME_PRESETS,
  type ActivityDto,
  type PlatformRole,
} from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import {
  addMember,
  cleanupTestData,
  createTestRestaurant,
  createTestUser,
  TEST_PASSWORD,
} from './helpers';

/** The Super Admin's record of what everyone did: complete, old → new, and easy to search. */

describe('diffChanges / activityChanges (pure)', () => {
  it('lists only what differs, with dotted paths', () => {
    expect(diffChanges({ a: 1, b: { c: 'x', d: 2 } }, { a: 1, b: { c: 'y', d: 2 } })).toEqual([
      { field: 'b.c', from: 'x', to: 'y' },
    ]);
    expect(diffChanges({ note: null }, { note: '' })).toEqual([]);
    // the same photo, with its keys in another order (as Postgres returns them)
    expect(diffChanges({ i: [{ url: 'u', alt: 'a' }] }, { i: [{ alt: 'a', url: 'u' }] })).toEqual(
      [],
    );
  });
  it('matches website sections by type; moving one is a single change', () => {
    const about = { type: 'about', title: 'Us' };
    const menu = { type: 'menu', title: 'Food' };
    expect(diffChanges({ s: [about, menu] }, { s: [menu, { ...about, title: 'We' }] })).toEqual([
      { field: 's.order', from: ['about', 'menu'], to: ['menu', 'about'] },
      { field: 's.about.title', from: 'Us', to: 'We' },
    ]);
  });
  it('reads records written in the older shapes', () => {
    expect(
      activityChanges({ changes: { name: 'B', tax: 5 }, before: { name: 'A', tax: 5 } }),
    ).toEqual([{ field: 'name', from: 'A', to: 'B' }]);
    expect(activityChanges({ from: 'DRAFT', to: 'ACTIVE' })).toEqual([
      { field: 'value', from: 'DRAFT', to: 'ACTIVE' },
    ]);
    expect(activityChanges({ changed: ['gstin'], gstin: { from: null, to: 'X' } })).toEqual([
      { field: 'gstin', from: null, to: 'X' },
    ]);
    expect(activityChanges(null)).toEqual([]);
  });
  it('names what the record is about, and keeps the other details', () => {
    expect(activitySubject({ orderNumber: 14, name: 'Dosa' })).toBe('Order #14 · Dosa');
    expect(activitySubject({ ids: [] })).toBeNull();
    expect(activityDetails({ name: 'Dosa', diff: [], reason: 'late' })).toEqual([
      { field: 'name', value: 'Dosa' },
      { field: 'reason', value: 'late' },
    ]);
  });
});

const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;
let superAdmin: string, admin: string, owner: string, waiter: string;
let waiterUser: { id: string; email: string };
let rid: string;
let slug: string;

/** The newest record of an action, as the Super Admin gets it. */
async function seen(action: string, query: Record<string, string> = {}) {
  const res = await request(app)
    .get('/api/v1/platform/activity')
    .query({ action, restaurantId: rid, ...query })
    .set('Cookie', superAdmin);
  expect(res.status).toBe(200);
  return res.body.data as ActivityDto[];
}

beforeAll(async () => {
  const sa = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  const ad = await createTestUser({ platformRole: 'ADMIN' });
  superAdmin = as(sa.id, 'SUPER_ADMIN');
  admin = as(ad.id, 'ADMIN');
  const r = await createTestRestaurant(sa.id);
  rid = r.id;
  slug = r.slug;
  await prisma.restaurant.update({
    where: { id: rid },
    data: { theme: THEME_PRESETS[DEFAULT_THEME_PRESET].theme },
  });
  const o = await createTestUser({ name: 'Olive Owner' });
  await addMember(o.id, rid, 'OWNER');
  owner = as(o.id);
  waiterUser = await createTestUser({ name: 'Wasim Waiter' });
  await addMember(waiterUser.id, rid, 'WAITER');
  waiter = as(waiterUser.id);
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('what the Super Admin can look up', () => {
  it('a small website change shows exactly which fields changed, old and new', async () => {
    const theme = structuredClone(THEME_PRESETS[DEFAULT_THEME_PRESET].theme);
    const old = { primary: theme.colors.primary, title: theme.hero.title };
    theme.colors.primary = '#123456';
    theme.hero.title = 'Namaste';
    const save = (body: object) =>
      request(app).patch(`/api/v1/restaurants/${rid}/theme`).set('Cookie', owner).send(body);
    expect((await save(theme)).status).toBe(200);
    const [first] = await seen('restaurant.theme');
    expect(first).toMatchObject({ actorRole: 'OWNER', actor: { name: 'Olive Owner' } });
    expect(first!.restaurantName).toMatch(/^Test /);
    const changes = activityChanges(first!.meta);
    expect(changes).toHaveLength(2);
    expect(changes).toContainEqual({ field: 'colors.primary', from: old.primary, to: '#123456' });
    expect(changes).toContainEqual({ field: 'hero.title', from: old.title, to: 'Namaste' });

    // Website sections too, and taking something away.
    const site = siteOf(theme);
    expect((await save({ ...theme, logoUrl: 'https://example.com/l.png', site })).status).toBe(200);
    site.footer = {
      ...site.footer,
      variant: site.footer.variant === 'simple' ? 'columns' : 'simple',
    };
    expect((await save({ ...theme, site })).status).toBe(200);
    const [latest] = await seen('restaurant.theme');
    expect(
      activityChanges(latest!.meta)
        .map((c) => c.field)
        .sort(),
    ).toEqual(['logoUrl', 'site.footer.variant']);
  });

  it('settings and billing settings keep old and new values', async () => {
    const r = await request(app)
      .patch(`/api/v1/restaurants/${rid}`)
      .set('Cookie', owner)
      .send({ taxPercent: 12, kioskOrdering: true });
    expect(r.status).toBe(200);
    const changes = activityChanges((await seen('restaurant.update'))[0]!.meta);
    expect(changes).toContainEqual({ field: 'kioskOrdering', from: false, to: true });
    expect(changes.find((c) => c.field === 'taxPercent')?.to).toBe(12);

    const b = await request(app)
      .patch(`/api/v1/restaurants/${rid}/billing`)
      .set('Cookie', owner)
      .send({ billFooter: 'Come again' });
    expect(b.status).toBe(200);
    expect(activityChanges((await seen('billing'))[0]!.meta)).toEqual([
      { field: 'billFooter', from: null, to: 'Come again' },
    ]);
  });

  it('sign-in and sign-out carry the role and the restaurant', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/v1/auth/login')
      .send({ email: waiterUser.email, password: TEST_PASSWORD, restaurant: slug });
    expect(login.status).toBe(200);
    expect((await agent.post('/api/v1/auth/logout')).status).toBe(200);
    const rows = await seen('auth');
    expect(rows.map((r) => [r.action, r.actorRole, r.actor.id])).toEqual([
      ['auth.logout', 'WAITER', waiterUser.id],
      ['auth.login', 'WAITER', waiterUser.id],
    ]);
  });

  it('finds people by name, email or role, restaurant staff included', async () => {
    const actors = (rows: ActivityDto[]) => new Set(rows.map((r) => r.actor.id));
    expect(actors(await seen('auth', { who: 'wasim' }))).toEqual(new Set([waiterUser.id]));
    expect(await seen('auth', { who: 'olive' })).toEqual([]);
    expect(actors(await seen('auth', { role: 'WAITER' }))).toEqual(new Set([waiterUser.id]));
    expect(await seen('auth', { role: 'CHEF' })).toEqual([]);
  });

  it('older records without a role go by the role the person has now', async () => {
    await prisma.activityLog.create({
      data: {
        actorId: waiterUser.id,
        action: 'table.update',
        entityType: 'Table',
        restaurantId: rid,
      },
    });
    const [row] = await seen('table', { role: 'WAITER' });
    expect(row?.actorRole).toBe('WAITER');
  });

  it('a group does not mix in another that starts the same way', async () => {
    const actions = (await seen('bill')).map((r) => r.action);
    expect(actions).toEqual([]); // billing.update is there, but it is not a bill
  });

  it('only the Super Admin sees everyone: an Admin gets their own, restaurant staff nothing', async () => {
    const own = await request(app)
      .get('/api/v1/platform/activity')
      .query({ who: 'wasim' })
      .set('Cookie', admin);
    expect(own.status).toBe(200);
    expect(own.body.data).toEqual([]);
    for (const c of [owner, waiter]) {
      expect((await request(app).get('/api/v1/platform/activity').set('Cookie', c)).status).toBe(
        403,
      );
    }
  });
});
