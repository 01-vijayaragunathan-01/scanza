import type { PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let admin: string;
let A: { id: string; slug: string };
let B: { id: string; slug: string };
let owner: string, manager: string, waiter: string, chef: string, managerB: string;

async function memberCookie(restaurantId: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF') {
  const u = await createTestUser({ name: `T ${role}` });
  await addMember(u.id, restaurantId, role);
  return cookie(u.id);
}

const cats = (rid = A.id) => `/api/v1/restaurants/${rid}/categories`;
const dishes = (rid = A.id) => `/api/v1/restaurants/${rid}/dishes`;

async function newCategory(name: string, c = owner, rid = A.id) {
  const res = await request(app).post(cats(rid)).set('Cookie', c).send({ name });
  expect(res.status).toBe(201);
  return res.body.data as { id: string; sortOrder: number };
}
async function newDish(body: Record<string, unknown>, c = manager, rid = A.id) {
  const res = await request(app).post(dishes(rid)).set('Cookie', c).send(body);
  expect(res.status).toBe(201);
  return res.body.data as { id: string; sortOrder: number; categoryId: string };
}

beforeAll(async () => {
  const a = await createTestUser({ platformRole: 'ADMIN' });
  admin = cookie(a.id, 'ADMIN');
  A = await createTestRestaurant(a.id);
  B = await createTestRestaurant(a.id);
  owner = await memberCookie(A.id, 'OWNER');
  manager = await memberCookie(A.id, 'MANAGER');
  waiter = await memberCookie(A.id, 'WAITER');
  chef = await memberCookie(A.id, 'CHEF');
  managerB = await memberCookie(B.id, 'MANAGER');
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('categories', () => {
  it('owner creates, names are unique per restaurant, activity logged', async () => {
    const c = await newCategory('Starters');
    expect(c).toMatchObject({ name: 'Starters', isActive: true, dishCount: 0 });
    const dup = await request(app)
      .post(cats())
      .set('Cookie', manager)
      .send({ name: '  starters ' });
    expect(dup.status).toBe(409);
    // Same name in another restaurant is fine.
    await newCategory('Starters', managerB, B.id);
    expect(
      await prisma.activityLog.count({ where: { action: 'category.create', entityId: c.id } }),
    ).toBe(1);
  });

  it('waiters and chefs can read but not change the menu', async () => {
    expect((await request(app).get(cats()).set('Cookie', waiter)).status).toBe(200);
    expect((await request(app).get(dishes()).set('Cookie', chef)).status).toBe(200);
    for (const c of [waiter, chef]) {
      expect((await request(app).post(cats()).set('Cookie', c).send({ name: 'Nope' })).status).toBe(
        403,
      );
    }
    expect((await request(app).get(cats()).set('Cookie', managerB)).status).toBe(403);
  });

  it('reorders with the full id list only', async () => {
    const r = await createTestRestaurant((await createTestUser({ platformRole: 'ADMIN' })).id);
    const x = await newCategory('X', admin, r.id);
    const y = await newCategory('Y', admin, r.id);
    const z = await newCategory('Z', admin, r.id);
    const url = `${cats(r.id)}/reorder`;
    expect(
      (
        await request(app)
          .patch(url)
          .set('Cookie', admin)
          .send({ ids: [z.id, x.id] })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(url)
          .set('Cookie', admin)
          .send({ ids: [z.id, x.id, y.id, 'other'] })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(url)
          .set('Cookie', admin)
          .send({ ids: [z.id, z.id, x.id] })
      ).status,
    ).toBe(400);
    const ok = await request(app)
      .patch(url)
      .set('Cookie', admin)
      .send({ ids: [z.id, x.id, y.id] });
    expect(ok.status).toBe(200);
    expect(ok.body.data.map((c: { name: string }) => c.name)).toEqual(['Z', 'X', 'Y']);
    expect(ok.body.data.map((c: { sortOrder: number }) => c.sortOrder)).toEqual([0, 1, 2]);
  });

  it('a category with dishes cannot be deleted; an empty one is soft-deleted', async () => {
    const c = await newCategory('Soups');
    const d = await newDish({ categoryId: c.id, name: 'Tomato soup', priceInPaise: 12000 });
    const blocked = await request(app).delete(`${cats()}/${c.id}`).set('Cookie', owner);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details).toEqual({ dishCount: 1 });

    expect((await request(app).delete(`${dishes()}/${d.id}`).set('Cookie', owner)).status).toBe(
      200,
    );
    expect((await request(app).delete(`${cats()}/${c.id}`).set('Cookie', owner)).status).toBe(200);
    const list = await request(app).get(cats()).set('Cookie', owner);
    expect(list.body.data.map((x: { id: string }) => x.id)).not.toContain(c.id);
    const row = await prisma.menuCategory.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.deletedAt).not.toBeNull();
    // A deleted category's name can be reused.
    await newCategory('Soups');
  });
});

describe('dishes', () => {
  let mains: { id: string }, desserts: { id: string };
  beforeAll(async () => {
    mains = await newCategory('Mains');
    desserts = await newCategory('Desserts');
  });

  it('creates with defaults and appends to the category', async () => {
    const d1 = await newDish({ categoryId: mains.id, name: 'Paneer Tikka', priceInPaise: 24900 });
    expect(d1).toMatchObject({
      isVeg: true,
      spiceLevel: 0,
      isAvailable: true,
      isFeatured: false,
      description: null,
      imageUrl: null,
      prepTimeMins: null,
    });
    const d2 = await newDish({
      categoryId: mains.id,
      name: 'Chicken Curry',
      priceInPaise: 32900,
      isVeg: false,
      spiceLevel: 2,
    });
    expect(d2.sortOrder).toBe(d1.sortOrder + 1);
  });

  it('validates price, spice level, category and image url', async () => {
    const bad = [
      { categoryId: mains.id, name: 'X dish', priceInPaise: -1 },
      { categoryId: mains.id, name: 'X dish', priceInPaise: 1.5 },
      { categoryId: mains.id, name: 'X dish', priceInPaise: 100, spiceLevel: 4 },
    ];
    for (const body of bad) {
      expect((await request(app).post(dishes()).set('Cookie', manager).send(body)).status).toBe(
        400,
      );
    }
    const otherCat = await newCategory('B only', managerB, B.id);
    const foreign = await request(app)
      .post(dishes())
      .set('Cookie', manager)
      .send({ categoryId: otherCat.id, name: 'Sneaky', priceInPaise: 100 });
    expect(foreign.status).toBe(404);

    const hotlink = await request(app).post(dishes()).set('Cookie', manager).send({
      categoryId: mains.id,
      name: 'Pic',
      priceInPaise: 100,
      imageUrl: 'https://example.com/x.webp',
    });
    expect(hotlink.status).toBe(400);
    const otherTenantImg = `${env.UPLOAD_PUBLIC_URL}/${B.id}/abcdefgh12345678.webp`;
    expect(
      (
        await request(app)
          .post(dishes())
          .set('Cookie', manager)
          .send({ categoryId: mains.id, name: 'Pic', priceInPaise: 100, imageUrl: otherTenantImg })
      ).status,
    ).toBe(400);
    const own = await newDish({
      categoryId: mains.id,
      name: 'Pic',
      priceInPaise: 100,
      imageUrl: `${env.UPLOAD_PUBLIC_URL}/${A.id}/abcdefgh12345678.webp`,
    });
    expect(own.categoryId).toBe(mains.id);
  });

  it('updates fields, moves category (to the end), logs the old values', async () => {
    await newDish({ categoryId: desserts.id, name: 'Kulfi', priceInPaise: 9900 });
    const d = await newDish({ categoryId: mains.id, name: 'Gulab Jamun', priceInPaise: 8900 });
    const res = await request(app)
      .patch(`${dishes()}/${d.id}`)
      .set('Cookie', manager)
      .send({ categoryId: desserts.id, priceInPaise: 9900, description: 'Two pieces' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      categoryId: desserts.id,
      priceInPaise: 9900,
      description: 'Two pieces',
      sortOrder: 1,
    });
    const log = await prisma.activityLog.findFirst({
      where: { action: 'dish.update', entityId: d.id },
    });
    expect(log?.meta).toMatchObject({ before: { priceInPaise: 8900, categoryId: mains.id } });
    expect(
      (await request(app).patch(`${dishes()}/${d.id}`).set('Cookie', manager).send({})).status,
    ).toBe(400);
  });

  it('lists with filters and pagination', async () => {
    const all = await request(app).get(dishes()).set('Cookie', waiter);
    expect(all.status).toBe(200);
    expect(all.body.meta.total).toBeGreaterThanOrEqual(5);
    const nonVeg = await request(app).get(dishes()).query({ isVeg: 'false' }).set('Cookie', waiter);
    expect(nonVeg.body.data.map((d: { name: string }) => d.name)).toEqual(['Chicken Curry']);
    const search = await request(app)
      .get(dishes())
      .query({ search: 'kulf', categoryId: desserts.id })
      .set('Cookie', waiter);
    expect(search.body.data).toHaveLength(1);
    const page = await request(app).get(dishes()).query({ limit: 2 }).set('Cookie', waiter);
    expect(page.body.data).toHaveLength(2);
    expect(page.body.meta.totalPages).toBeGreaterThanOrEqual(3);
  });

  it('sold-out toggle: chef yes, waiter no; chef cannot edit the dish', async () => {
    const d = await newDish({ categoryId: mains.id, name: 'Biryani', priceInPaise: 29900 });
    const off = await request(app)
      .patch(`${dishes()}/${d.id}/availability`)
      .set('Cookie', chef)
      .send({ isAvailable: false });
    expect(off.status).toBe(200);
    expect(off.body.data.isAvailable).toBe(false);
    expect(
      await prisma.activityLog.count({ where: { action: 'dish.availability', entityId: d.id } }),
    ).toBe(1);
    expect(
      (
        await request(app)
          .patch(`${dishes()}/${d.id}/availability`)
          .set('Cookie', waiter)
          .send({ isAvailable: true })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`${dishes()}/${d.id}`)
          .set('Cookie', chef)
          .send({ name: 'Renamed' })
      ).status,
    ).toBe(403);
  });

  it('reorders dishes within a category', async () => {
    const c = await newCategory('Breads');
    const a = await newDish({ categoryId: c.id, name: 'Naan', priceInPaise: 4000 });
    const b = await newDish({ categoryId: c.id, name: 'Roti', priceInPaise: 3000 });
    const url = `${dishes()}/reorder`;
    expect(
      (
        await request(app)
          .patch(url)
          .set('Cookie', manager)
          .send({ categoryId: c.id, ids: [b.id] })
      ).status,
    ).toBe(400);
    const ok = await request(app)
      .patch(url)
      .set('Cookie', manager)
      .send({ categoryId: c.id, ids: [b.id, a.id] });
    expect(ok.status).toBe(200);
    expect(ok.body.data.map((d: { name: string }) => d.name)).toEqual(['Roti', 'Naan']);
  });
});

describe('tenant isolation', () => {
  it("a manager of restaurant B cannot touch restaurant A's dish", async () => {
    const c = await newCategory('Isolation');
    const d = await newDish({ categoryId: c.id, name: 'Secret dish', priceInPaise: 1000 });

    // Through A's URL: not a member → 403.
    expect(
      (
        await request(app)
          .patch(`${dishes()}/${d.id}`)
          .set('Cookie', managerB)
          .send({ priceInPaise: 1 })
      ).status,
    ).toBe(403);
    expect((await request(app).delete(`${dishes()}/${d.id}`).set('Cookie', managerB)).status).toBe(
      403,
    );
    // Through B's own URL with A's dish id: not found → 404.
    const viaB = `${dishes(B.id)}/${d.id}`;
    expect(
      (await request(app).patch(viaB).set('Cookie', managerB).send({ priceInPaise: 1 })).status,
    ).toBe(404);
    expect((await request(app).delete(viaB).set('Cookie', managerB)).status).toBe(404);
    expect(
      (
        await request(app)
          .patch(`${viaB}/availability`)
          .set('Cookie', managerB)
          .send({ isAvailable: false })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`${cats(B.id)}/${c.id}`)
          .set('Cookie', managerB)
          .send({ name: 'Mine' })
      ).status,
    ).toBe(404);
    // B's list never shows A's dishes.
    const list = await request(app).get(dishes(B.id)).set('Cookie', managerB);
    expect(list.body.data.map((x: { id: string }) => x.id)).not.toContain(d.id);

    const row = await prisma.dish.findUniqueOrThrow({ where: { id: d.id } });
    expect(row).toMatchObject({ priceInPaise: 1000, deletedAt: null, isAvailable: true });
  });
});

describe('GET /public/restaurants/:slug/menu', () => {
  it('returns active categories with sorted dishes, sold-out flagged, deleted hidden', async () => {
    const r = await createTestRestaurant((await createTestUser({ platformRole: 'ADMIN' })).id);
    const c1 = await newCategory('First', admin, r.id);
    const c2 = await newCategory('Second', admin, r.id);
    const hidden = await newCategory('Hidden', admin, r.id);
    await newCategory('Empty', admin, r.id);
    await newDish({ categoryId: c2.id, name: 'Lassi', priceInPaise: 6000 }, admin, r.id);
    const soldOut = await newDish(
      { categoryId: c1.id, name: 'Samosa', priceInPaise: 3000 },
      admin,
      r.id,
    );
    await newDish({ categoryId: c1.id, name: 'Pakora', priceInPaise: 3500 }, admin, r.id);
    const gone = await newDish({ categoryId: c1.id, name: 'Gone', priceInPaise: 1 }, admin, r.id);
    await newDish({ categoryId: hidden.id, name: 'Secret', priceInPaise: 1 }, admin, r.id);
    await request(app)
      .patch(`${dishes(r.id)}/${soldOut.id}/availability`)
      .set('Cookie', admin)
      .send({ isAvailable: false });
    await request(app)
      .delete(`${dishes(r.id)}/${gone.id}`)
      .set('Cookie', admin);
    await request(app)
      .patch(`${cats(r.id)}/${hidden.id}`)
      .set('Cookie', admin)
      .send({ isActive: false });

    const res = await request(app).get(`/api/v1/public/restaurants/${r.slug}/menu`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('public');
    const menu = res.body.data as {
      categories: { name: string; dishes: { name: string; isAvailable: boolean }[] }[];
    };
    expect(menu.categories.map((c) => c.name)).toEqual(['First', 'Second']);
    expect(menu.categories[0]!.dishes.map((d) => [d.name, d.isAvailable])).toEqual([
      ['Samosa', false],
      ['Pakora', true],
    ]);
    // Exactly these fields (Prompt 30 added the options ones, 31 the combo items): nothing internal like categoryId or sortOrder.
    expect(Object.keys(menu.categories[0]!.dishes[0]!).sort()).toEqual([
      'availableFrom',
      'availableTo',
      'comboItems',
      'description',
      'dishType',
      'id',
      'imageUrl',
      'isAvailable',
      'isFeatured',
      'isVeg',
      'name',
      'options',
      'prepTimeMins',
      'priceInPaise',
      'pricing',
      'specialPriceInPaise',
      'spiceLevel',
      'topImageUrl',
      'typeTag',
    ]);

    await prisma.restaurant.update({ where: { id: r.id }, data: { status: 'DRAFT' } });
    const draft = await request(app).get(`/api/v1/public/restaurants/${r.slug}/menu`);
    expect(draft.status).toBe(404);
    expect(draft.body.error.code).toBe('RESTAURANT_NOT_PUBLISHED');
    expect((await request(app).get('/api/v1/public/restaurants/no-such-place/menu')).status).toBe(
      404,
    );
  });
});
