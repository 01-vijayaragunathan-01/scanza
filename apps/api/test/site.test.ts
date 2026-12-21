import {
  defaultSite,
  DEFAULT_THEME_PRESET,
  siteOf,
  SITE_SECTION_TYPES,
  tenantThemeSchema,
  THEME_PRESETS,
  type PlatformRole,
  type PublicRestaurantDto,
  type TenantTheme,
} from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Prompt 34: the redesigned website's theme choices, new sections and the real guest rating. */
const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;
let owner: string;
let R: { id: string; slug: string };

beforeAll(async () => {
  const sa = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  const r = await createTestRestaurant(sa.id);
  R = { id: r.id, slug: r.slug };
  await prisma.restaurant.update({
    where: { id: r.id },
    data: { theme: THEME_PRESETS[DEFAULT_THEME_PRESET].theme },
  });
  const o = await createTestUser();
  await addMember(o.id, r.id, 'OWNER');
  owner = as(o.id);
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('theme and site (pure)', () => {
  it('every preset, old and new, is a valid theme', () => {
    for (const p of Object.values(THEME_PRESETS)) {
      expect(tenantThemeSchema.safeParse(p.theme).success, p.id).toBe(true);
    }
    expect(THEME_PRESETS['saffron-cream'].theme.layout).toMatchObject({
      homeStyle: 'hub',
      cardStyle: 'shadow',
    });
  });

  it('a site saved before the new sections gets them, switched off', () => {
    const old = defaultSite();
    old.sections = old.sections.filter((s) => s.type !== 'offers' && s.type !== 'feedback');
    const theme = { ...THEME_PRESETS[DEFAULT_THEME_PRESET].theme, site: old } as TenantTheme;
    const site = siteOf(theme);
    expect(site.sections.map((s) => s.type).sort()).toEqual([...SITE_SECTION_TYPES].sort());
    expect(
      site.sections
        .filter((s) => s.type === 'offers' || s.type === 'feedback')
        .every((s) => !s.enabled),
    ).toBe(true);
    // a brand-new site has them on
    expect(defaultSite().sections.find((s) => s.type === 'feedback')?.enabled).toBe(true);
  });
});

describe('the website editor saves the new choices', () => {
  it('fonts, text size, card style, home style and the new sections', async () => {
    const theme: TenantTheme = {
      ...THEME_PRESETS['teal-calm'].theme,
      font: { heading: 'Fraunces', body: 'Nunito', scale: 'lg' },
      layout: {
        ...THEME_PRESETS['teal-calm'].theme.layout,
        cardStyle: 'flat',
        homeStyle: 'classic',
      },
      site: defaultSite(),
    };
    const res = await request(app)
      .patch(`/api/v1/restaurants/${R.id}/theme`)
      .set('Cookie', owner)
      .send(theme);
    expect(res.status).toBe(200);
    const saved = (await prisma.restaurant.findUniqueOrThrow({ where: { id: R.id } }))
      .theme as TenantTheme;
    expect(saved.font).toEqual({ heading: 'Fraunces', body: 'Nunito', scale: 'lg' });
    expect(saved.layout).toMatchObject({ cardStyle: 'flat', homeStyle: 'classic' });
    expect(saved.site?.sections.map((s) => s.type)).toContain('offers');

    const bad = await request(app)
      .patch(`/api/v1/restaurants/${R.id}/theme`)
      .set('Cookie', owner)
      .send({ ...theme, font: { ...theme.font, scale: 'xl' } });
    expect(bad.status).toBe(400);
  });
});

describe('the hub’s rating', () => {
  it('comes from the guests’ own feedback, and is null until someone rates', async () => {
    const before = await request(app).get(`/api/v1/public/restaurants/${R.slug}`);
    expect((before.body.data as PublicRestaurantDto).rating).toBeNull();
    await prisma.feedback.createMany({
      data: [5, 4, 4].map((overall) => ({ restaurantId: R.id, overall })),
    });
    const after = await request(app).get(`/api/v1/public/restaurants/${R.slug}`);
    expect((after.body.data as PublicRestaurantDto).rating).toEqual({ average: 4.3, count: 3 });
  });
});
