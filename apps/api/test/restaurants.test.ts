import {
  applySiteTemplate,
  checkThemeContrast,
  defaultSite,
  contrastRatio,
  THEME_PRESETS,
  tenantThemeSchema,
  type PlatformRole,
  type TenantTheme,
} from '@scanzaa/shared';
import { nanoid } from 'nanoid';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestUser, testEmail } from './helpers';

const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;
const newSlug = () =>
  `t-${nanoid(8)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, 'x')}`;
const theme: TenantTheme = {
  ...THEME_PRESETS['spice-red'].theme,
  hero: { title: 'Hi', subtitle: '' },
};

const body = (overrides: Record<string, unknown> = {}) => ({
  name: 'Test Kitchen',
  slug: newSlug(),
  phone: '+91 90000 11111',
  theme,
  owner: { name: 'Owner Person', email: testEmail('owner') },
  ...overrides,
});

let sa: string, admin: string, sales: string, sales2: string;

beforeAll(async () => {
  sa = cookie((await createTestUser({ platformRole: 'SUPER_ADMIN' })).id, 'SUPER_ADMIN');
  admin = cookie((await createTestUser({ platformRole: 'ADMIN' })).id, 'ADMIN');
  const s1 = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
  const s2 = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
  sales = cookie(s1.id, 'SALES_EXECUTIVE');
  sales2 = cookie(s2.id, 'SALES_EXECUTIVE');
});

afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('theme presets & contrast', () => {
  it('has 10 valid presets with no contrast warnings', () => {
    // 6 originals + 4 calm ones (Prompt 34)
    expect(Object.keys(THEME_PRESETS)).toHaveLength(10);
    for (const p of Object.values(THEME_PRESETS)) {
      expect(tenantThemeSchema.safeParse(p.theme).success).toBe(true);
      expect(checkThemeContrast(p.theme)).toEqual([]);
    }
  });

  it('computes WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });
});

describe('GET /restaurants/check-slug', () => {
  const check = (slug: string, c = admin) =>
    request(app).get('/api/v1/restaurants/check-slug').query({ slug }).set('Cookie', c);

  it('reports invalid, reserved, taken and available', async () => {
    expect((await check('A b!')).body.data).toMatchObject({ available: false, reason: 'invalid' });
    expect((await check('-bad-')).body.data).toMatchObject({ available: false, reason: 'invalid' });
    expect((await check('admin')).body.data).toMatchObject({
      available: false,
      reason: 'reserved',
    });
    expect((await check('demo')).body.data).toMatchObject({ available: false, reason: 'taken' });
    const free = (await check(newSlug())).body.data;
    expect(free.available).toBe(true);
    expect(free.siteUrl).toContain(free.slug);
  });

  it('is for admins only', async () => {
    expect((await check('anything', sales)).status).toBe(403);
  });
});

describe('POST /restaurants', () => {
  it('creates restaurant + new OWNER in one go and returns the temp password once', async () => {
    const input = body({ status: 'ACTIVE' });
    const res = await request(app).post('/api/v1/restaurants').set('Cookie', admin).send(input);
    expect(res.status).toBe(201);
    const data = res.body.data;
    expect(data.restaurant).toMatchObject({
      slug: input.slug,
      status: 'ACTIVE',
      qrOrdering: true,
      waiterOrdering: true,
      kioskOrdering: false,
      taxPercent: 5,
    });
    expect(data.restaurant.siteUrl).toContain(input.slug);
    expect(data.restaurant.counts).toEqual({ tables: 0, dishes: 0, staff: 1 });
    expect(data.owner.isNewUser).toBe(true);
    expect(data.tempPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(data.warnings).toEqual([]);

    const member = await prisma.restaurantMember.findFirstOrThrow({
      where: { restaurantId: data.restaurant.id },
      include: { user: true },
    });
    expect(member.role).toBe('OWNER');
    expect(member.user.mustChangePassword).toBe(true);
    expect(
      await prisma.activityLog.count({
        where: { action: 'restaurant.create', entityId: data.restaurant.id },
      }),
    ).toBe(1);

    const login = await request(app)
      .post('/api/v1/auth/login')
      // Owners sign in on their restaurant's website (2026-12-24).
      .send({ email: input.owner.email, password: data.tempPassword, restaurant: input.slug });
    expect(login.status).toBe(200);
    expect(login.body.data.memberships[0]).toMatchObject({ slug: input.slug, role: 'OWNER' });
  });

  it('links an existing restaurant-only user as owner (no temp password)', async () => {
    const existing = await createTestUser();
    const res = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(body({ owner: { name: 'Ignored', email: existing.email } }));
    expect(res.status).toBe(201);
    expect(res.body.data.owner).toMatchObject({ id: existing.id, isNewUser: false });
    expect(res.body.data.tempPassword).toBeNull();
  });

  it('rejects a Scanzaa team email as owner, a taken slug, a reserved slug and a bad theme', async () => {
    const teamUser = await createTestUser({ platformRole: 'ADMIN' });
    const team = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(body({ owner: { name: 'X Y', email: teamUser.email } }));
    expect(team.status).toBe(409);

    const taken = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(body({ slug: 'demo' }));
    expect(taken.status).toBe(409);

    const reserved = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(body({ slug: 'api' }));
    expect(reserved.status).toBe(400);

    const badTheme = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(body({ theme: { ...theme, colors: { ...theme.colors, primary: 'red' } } }));
    expect(badTheme.status).toBe(400);
    expect(JSON.stringify(badTheme.body.error.details)).toContain('theme.colors.primary');
  });

  it('is forbidden for sales executives', async () => {
    const res = await request(app).post('/api/v1/restaurants').set('Cookie', sales).send(body());
    expect(res.status).toBe(403);
  });

  it('from a lead: links it, marks it WON, and the lead cannot be converted again', async () => {
    const lead = await request(app)
      .post('/api/v1/leads')
      .set('Cookie', sales)
      .send({ restaurantName: 'Lead Diner', contactName: 'Meera', phone: '+91 90000 22222' });
    const leadId = lead.body.data.id as string;

    const res = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(body({ leadId }));
    expect(res.status).toBe(201);
    expect(res.body.data.restaurant.leadId).toBe(leadId);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: leadId } })).status).toBe('WON');

    expect(
      (await request(app).post(`/api/v1/leads/${leadId}/convert`).set('Cookie', admin)).status,
    ).toBe(409);

    // the sales exec now sees that restaurant in their list; another one doesn't
    const mine = await request(app).get('/api/v1/restaurants').set('Cookie', sales);
    expect((mine.body.data as { id: string }[]).map((r) => r.id)).toContain(
      res.body.data.restaurant.id,
    );
    const theirs = await request(app).get('/api/v1/restaurants').set('Cookie', sales2);
    expect((theirs.body.data as { id: string }[]).map((r) => r.id)).not.toContain(
      res.body.data.restaurant.id,
    );
  });
});

describe('managing a restaurant', () => {
  let rid = '';
  let slug = '';
  let ownerCookie = '';
  let managerCookie = '';
  let strangerCookie = '';

  beforeAll(async () => {
    const res = await request(app).post('/api/v1/restaurants').set('Cookie', admin).send(body());
    rid = res.body.data.restaurant.id;
    slug = res.body.data.restaurant.slug;
    ownerCookie = cookie(res.body.data.owner.id);
    const manager = await createTestUser();
    await addMember(manager.id, rid, 'MANAGER');
    managerCookie = cookie(manager.id);
    const other = await request(app).post('/api/v1/restaurants').set('Cookie', admin).send(body());
    strangerCookie = cookie(other.body.data.owner.id);
  });

  it('members can read, strangers cannot', async () => {
    expect(
      (await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', managerCookie)).status,
    ).toBe(200);
    const detail = await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', ownerCookie);
    expect(detail.body.data.theme.colors.primary).toBe(theme.colors.primary);
    expect(
      (await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', strangerCookie)).status,
    ).toBe(403);
  });

  it('owner edits info and theme (with contrast warnings) but not slug or status', async () => {
    const info = await request(app)
      .patch(`/api/v1/restaurants/${rid}`)
      .set('Cookie', ownerCookie)
      .send({
        address: '1 Park Street, Kolkata',
        qrOrdering: false,
        kioskOrdering: true,
        taxPercent: 12,
      });
    expect(info.status).toBe(200);
    expect(info.body.data).toMatchObject({
      qrOrdering: false,
      waiterOrdering: true,
      kioskOrdering: true,
      taxPercent: 12,
    });
    // Switching off the last remaining ways to order is refused, also when spread over requests.
    const none = await request(app)
      .patch(`/api/v1/restaurants/${rid}`)
      .set('Cookie', ownerCookie)
      .send({ waiterOrdering: false, kioskOrdering: false });
    expect(none.status).toBe(400);
    const allOff = await request(app)
      .patch(`/api/v1/restaurants/${rid}`)
      .set('Cookie', ownerCookie)
      .send({ qrOrdering: false, waiterOrdering: false, kioskOrdering: false });
    expect(allOff.status).toBe(400);

    const lowContrast = {
      ...theme,
      colors: { ...theme.colors, text: '#AAAAAA', background: '#FFFFFF' },
    };
    const th = await request(app)
      .patch(`/api/v1/restaurants/${rid}/theme`)
      .set('Cookie', ownerCookie)
      .send(lowContrast);
    expect(th.status).toBe(200);
    expect(th.body.data.restaurant.theme.colors.text).toBe('#AAAAAA');
    expect((th.body.data.warnings as { pair: string }[]).map((w) => w.pair)).toContain(
      'text/background',
    );

    const slugChange = await request(app)
      .patch(`/api/v1/restaurants/${rid}`)
      .set('Cookie', ownerCookie)
      .send({ slug: newSlug() });
    expect(slugChange.status).toBe(403);
    const status = await request(app)
      .patch(`/api/v1/restaurants/${rid}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'ACTIVE' });
    expect(status.status).toBe(403);
  });

  it('owner saves website sections; a theme saved without them keeps them; bad sections are refused', async () => {
    const site = defaultSite();
    const about = site.sections.find((x) => x.type === 'about');
    if (about?.type === 'about') about.body = 'Three generations of home-style cooking.';
    const gallery = site.sections.find((x) => x.type === 'gallery');
    if (gallery?.type === 'gallery') {
      gallery.images = [{ url: 'https://example.com/a.webp', alt: 'Dining room' }];
    }
    const designed = applySiteTemplate({ ...theme, site }, 'fine-dining');
    const saved = await request(app)
      .patch(`/api/v1/restaurants/${rid}/theme`)
      .set('Cookie', ownerCookie)
      .send(designed);
    expect(saved.status).toBe(200);
    expect(saved.body.data.restaurant.theme.site.template).toBe('fine-dining');
    expect(saved.body.data.restaurant.theme.font.heading).toBe('Cormorant Garamond');

    // The Settings wizard sends the look only: the sections stay.
    const lookOnly = await request(app)
      .patch(`/api/v1/restaurants/${rid}/theme`)
      .set('Cookie', ownerCookie)
      .send({ ...theme });
    expect(lookOnly.status).toBe(200);
    const kept = lookOnly.body.data.restaurant.theme.site;
    expect(kept.sections.find((x: { type: string }) => x.type === 'about').body).toContain(
      'Three generations',
    );

    const twice = await request(app)
      .patch(`/api/v1/restaurants/${rid}/theme`)
      .set('Cookie', ownerCookie)
      .send({ ...theme, site: { ...site, sections: [site.sections[0], site.sections[0]] } });
    expect(twice.status).toBe(400);
    const badHours = await request(app)
      .patch(`/api/v1/restaurants/${rid}/theme`)
      .set('Cookie', ownerCookie)
      .send({
        ...theme,
        site: {
          ...site,
          sections: site.sections.map((x) =>
            x.type === 'visit'
              ? { ...x, hours: [{ closed: false, open: '9am', close: '23:00' }] }
              : x,
          ),
        },
      });
    expect(badHours.status).toBe(400);
  });

  it('manager cannot edit the theme', async () => {
    const res = await request(app)
      .patch(`/api/v1/restaurants/${rid}/theme`)
      .set('Cookie', managerCookie)
      .send(theme);
    expect(res.status).toBe(403);
  });

  it('public endpoint: not published while DRAFT, public fields + cache headers when ACTIVE, unavailable when SUSPENDED', async () => {
    const draft = await request(app).get(`/api/v1/public/restaurants/${slug}`);
    expect(draft.status).toBe(404);
    expect(draft.body.error.code).toBe('RESTAURANT_NOT_PUBLISHED');

    expect(
      (
        await request(app)
          .patch(`/api/v1/restaurants/${rid}/status`)
          .set('Cookie', admin)
          .send({ status: 'ACTIVE' })
      ).status,
    ).toBe(200);
    const live = await request(app).get(`/api/v1/public/restaurants/${slug.toUpperCase()}`);
    expect(live.status).toBe(200);
    expect(live.headers['cache-control']).toContain('max-age=60');
    expect(Object.keys(live.body.data).sort()).toEqual(
      [
        'address',
        'currency',
        'logoUrl',
        'kioskOrdering',
        'name',
        'phone',
        'pricesIncludeTax',
        'qrOrdering',
        'rating', // Prompt 34: the guests' own average, or null
        'waiterOrdering',
        'slug',
        'taxPercent',
        'theme',
      ].sort(),
    );

    await request(app)
      .patch(`/api/v1/restaurants/${rid}/status`)
      .set('Cookie', admin)
      .send({ status: 'SUSPENDED' });
    expect((await request(app).get(`/api/v1/public/restaurants/${slug}`)).body.error.code).toBe(
      'RESTAURANT_UNAVAILABLE',
    );
    expect(
      (await request(app).get('/api/v1/public/restaurants/no-such-place')).body.error.code,
    ).toBe('NOT_FOUND');
    expect(
      await prisma.activityLog.count({ where: { action: 'restaurant.status', entityId: rid } }),
    ).toBe(2);
  });

  it('admin changes the slug; list search finds it', async () => {
    const next = newSlug();
    const res = await request(app)
      .patch(`/api/v1/restaurants/${rid}`)
      .set('Cookie', admin)
      .send({ slug: next });
    expect(res.status).toBe(200);
    slug = next;
    const list = await request(app)
      .get('/api/v1/restaurants')
      .query({ search: next })
      .set('Cookie', admin);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);
  });

  it('soft delete hides it everywhere but keeps the slug taken', async () => {
    const del = await request(app).delete(`/api/v1/restaurants/${rid}`).set('Cookie', admin);
    expect(del.status).toBe(200);
    expect(del.body.data).toEqual({ id: rid, hard: false });
    expect((await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', admin)).status).toBe(
      404,
    );
    expect(
      (await request(app).get(`/api/v1/restaurants/${rid}`).set('Cookie', ownerCookie)).status,
    ).toBe(403);
    expect((await request(app).get(`/api/v1/public/restaurants/${slug}`)).status).toBe(404);
    const check = await request(app)
      .get('/api/v1/restaurants/check-slug')
      .query({ slug })
      .set('Cookie', admin);
    expect(check.body.data.reason).toBe('taken');
  });

  it('hard delete needs SUPER_ADMIN and confirm=<slug>', async () => {
    expect(
      (
        await request(app)
          .delete(`/api/v1/restaurants/${rid}`)
          .query({ hard: 'true', confirm: slug })
          .set('Cookie', admin)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/v1/restaurants/${rid}`)
          .query({ hard: 'true' })
          .set('Cookie', sa)
      ).status,
    ).toBe(400);
    const ok = await request(app)
      .delete(`/api/v1/restaurants/${rid}`)
      .query({ hard: 'true', confirm: slug })
      .set('Cookie', sa);
    expect(ok.status).toBe(200);
    expect(ok.body.data).toEqual({ id: rid, hard: true });
    expect(await prisma.restaurant.findUnique({ where: { id: rid } })).toBeNull();
    expect(await prisma.restaurantMember.count({ where: { restaurantId: rid } })).toBe(0);
    expect(await prisma.activityLog.count({ where: { restaurantId: rid } })).toBeGreaterThan(0);
  });
});

describe('a Manager and a Cashier with the website (2026-12-24)', () => {
  it('creates their accounts with temporary passwords, shown once', async () => {
    const input = body({
      staff: [
        { name: 'Mani Manager', email: testEmail('mgr'), role: 'MANAGER' },
        { name: 'Kavi Cashier', email: testEmail('cash'), role: 'CASHIER' },
      ],
    });
    const res = await request(app).post('/api/v1/restaurants').set('Cookie', admin).send(input);
    expect(res.status).toBe(201);
    const staff = res.body.data.staff as { role: string; tempPassword: string | null }[];
    expect(staff.map((p) => p.role)).toEqual(['MANAGER', 'CASHIER']);
    expect(staff.every((p) => /^[A-Za-z0-9]{12}$/.test(p.tempPassword ?? ''))).toBe(true);
    const members = await prisma.restaurantMember.findMany({
      where: { restaurantId: res.body.data.restaurant.id },
      select: { role: true },
    });
    expect(members.map((m) => m.role).sort()).toEqual(['CASHIER', 'MANAGER', 'OWNER']);
    // The cashier signs in on the restaurant's website
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: (staff[1] as unknown as { email: string }).email,
        password: staff[1]!.tempPassword,
        restaurant: input.slug,
      });
    expect(login.status).toBe(200);
  });

  it('refuses the same email twice and a Scanzaa team email, before anything is made', async () => {
    const same = testEmail('dup');
    const dup = await request(app)
      .post('/api/v1/restaurants')
      .set('Cookie', admin)
      .send(
        body({
          owner: { name: 'O P', email: same },
          staff: [{ name: 'M M', email: same, role: 'MANAGER' }],
        }),
      );
    expect(dup.status).toBe(400);
    const team = await createTestUser({ platformRole: 'SALES_EXECUTIVE' });
    const input = body({ staff: [{ name: 'M M', email: team.email, role: 'MANAGER' }] });
    const res = await request(app).post('/api/v1/restaurants').set('Cookie', admin).send(input);
    expect(res.status).toBe(409);
    expect(await prisma.restaurant.count({ where: { slug: input.slug } })).toBe(0);
  });
});
