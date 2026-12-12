import type { PlatformRole, RestaurantRole } from '@scanzaa/shared';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import type { Response } from 'supertest';
import { prisma } from '../src/lib/prisma';

/** Every user created by tests uses this domain, so cleanup can find them. */
export const TEST_EMAIL_DOMAIN = '@test.scanzaa.local';
export const TEST_PASSWORD = 'Test-password-123';

let fastHash: Promise<string> | undefined;

export async function createTestUser(opts: { platformRole?: PlatformRole; name?: string } = {}) {
  fastHash ??= bcrypt.hash(TEST_PASSWORD, 4); // low cost keeps tests fast
  return prisma.user.create({
    data: {
      name: opts.name ?? 'Test User',
      email: `t-${nanoid(10).toLowerCase()}${TEST_EMAIL_DOMAIN}`,
      passwordHash: await fastHash,
      platformRole: opts.platformRole ?? null,
    },
  });
}

export async function createTestRestaurant(createdById: string) {
  const slug = `test-${nanoid(8)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, 'x')}`;
  return prisma.restaurant.create({
    data: { name: `Test ${slug}`, slug, createdById, status: 'ACTIVE', theme: {} },
  });
}

export async function addMember(userId: string, restaurantId: string, role: RestaurantRole) {
  return prisma.restaurantMember.create({ data: { userId, restaurantId, role } });
}

/** Deletes everything created by test users (activity logs → restaurants → users). */
export async function cleanupTestData() {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: TEST_EMAIL_DOMAIN } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return;
  await prisma.activityLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.lead.deleteMany({ where: { assignedToId: { in: ids } } });
  // Orders before restaurants (see deleteRestaurant: OrderItem → Dish is NO ACTION).
  await prisma.order.deleteMany({ where: { restaurant: { createdById: { in: ids } } } });
  await prisma.restaurant.deleteMany({ where: { createdById: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

export type ParsedCookie = { value: string; attrs: string };

/** Parses Set-Cookie headers into { name: { value, attrs } }. */
export function getCookies(res: Response): Record<string, ParsedCookie> {
  const raw = res.headers['set-cookie'] as unknown;
  const list = Array.isArray(raw) ? (raw as string[]) : typeof raw === 'string' ? [raw] : [];
  const out: Record<string, ParsedCookie> = {};
  for (const line of list) {
    const [pair = '', ...attrs] = line.split(';');
    const eq = pair.indexOf('=');
    out[pair.slice(0, eq).trim()] = { value: pair.slice(eq + 1), attrs: attrs.join(';').trim() };
  }
  return out;
}

/** Email in the test domain, for users created through the API. */
export const testEmail = (label: string) =>
  `t-${label}-${nanoid(6).toLowerCase()}${TEST_EMAIL_DOMAIN}`;
