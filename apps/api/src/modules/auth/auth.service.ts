import type { AuthMe, PlatformRole, RestaurantRole } from '@scanzaa/shared';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { BCRYPT_COST, REFRESH_REUSE_GRACE_MS } from '../../config/auth';
import { logActivity } from '../../lib/activity';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from '../../lib/tokens';
import { tenantSiteUrl } from '../../lib/tenantUrl';
import { AppError } from '../../utils/AppError';
import type { ChangePasswordInput, LoginInput } from './auth.schema';

export type IssuedTokens = { accessToken: string; refreshToken: string };

/** Hash compared against when the email is unknown, so response time doesn't reveal which emails exist. */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('scanzaa-timing-equalizer', BCRYPT_COST));

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

/** Creates a refresh-token row and signs a matching access token. */
async function issueTokens(
  userId: string,
  platformRole: PlatformRole | null,
  /** Staff: the restaurant whose website they signed in on. */
  site: string | null = null,
): Promise<IssuedTokens> {
  const refresh = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
      restaurantId: site,
    },
  });
  return {
    accessToken: signAccessToken({ userId, platformRole, site }),
    refreshToken: refresh.token,
  };
}

/** "anandham.scanzaa.in/staff": where a restaurant's staff sign in. */
export const staffLoginUrl = (slug: string) => `${tenantSiteUrl(slug)}/staff`;

export async function getMe(userId: string, site: string | null = null): Promise<AuthMe> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      platformRole: true,
      mustChangePassword: true,
      lastLoginAt: true,
      memberships: {
        where: { isActive: true, restaurant: { deletedAt: null } },
        orderBy: { createdAt: 'asc' },
        select: {
          role: true,
          restaurant: { select: { id: true, name: true, slug: true, status: true } },
        },
      },
    },
  });
  if (!user) throw AppError.unauthorized('Account not found or disabled');
  const home = site ? user.memberships.find((m) => m.restaurant.id === site) : undefined;
  if (site && !home) throw AppError.unauthorized('You no longer work at this restaurant');

  return {
    site: home
      ? { restaurantId: home.restaurant.id, slug: home.restaurant.slug, name: home.restaurant.name }
      : null,
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    platformRole: user.platformRole,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    memberships: user.memberships.map((m) => ({
      restaurantId: m.restaurant.id,
      restaurantName: m.restaurant.name,
      slug: m.restaurant.slug,
      status: m.restaurant.status,
      role: m.role,
    })),
  };
}

/** Sign-ins have no :rid. Someone who works in one restaurant is recorded there, with their role. */
function soleWorkplace(
  platformRole: PlatformRole | null,
  memberships: { restaurantId: string; role: RestaurantRole }[],
) {
  const only = memberships.length === 1 ? memberships[0]! : null;
  return {
    actorRole: platformRole ?? only?.role ?? null,
    restaurantId: platformRole ? null : (only?.restaurantId ?? null),
  };
}

/**
 * Where an account may sign in (2026-12-24): the Scanzaa team on the Scanzaa app only; restaurant staff only on their
 * own restaurant's website (`restaurant` = its slug). Returns the restaurant the session will be tied to, or null.
 * Runs after the password check, so it never tells a stranger whether an email exists.
 */
async function signInPlace(
  userId: string,
  platformRole: PlatformRole | null,
  slug: string | undefined,
): Promise<string | null> {
  if (!slug) {
    if (platformRole) return null;
    const sites = await prisma.restaurantMember.findMany({
      where: { userId, isActive: true, restaurant: { deletedAt: null } },
      select: { restaurant: { select: { slug: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const first = sites[0]?.restaurant;
    throw new AppError(
      403,
      'USE_RESTAURANT_SITE',
      first
        ? `Restaurant staff sign in on their restaurant's website: ${staffLoginUrl(first.slug)}`
        : 'This account is not part of any restaurant yet. Ask your restaurant owner.',
      {
        sites: sites.map((m) => ({
          name: m.restaurant.name,
          url: staffLoginUrl(m.restaurant.slug),
        })),
      },
    );
  }
  if (platformRole) {
    throw new AppError(
      403,
      'USE_SCANZAA_APP',
      'The Scanzaa team signs in on the Scanzaa app, not on a restaurant website.',
    );
  }
  const member = await prisma.restaurantMember.findFirst({
    where: { userId, isActive: true, restaurant: { slug, deletedAt: null } },
    select: { restaurantId: true },
  });
  if (!member) {
    throw new AppError(
      403,
      'NOT_THIS_RESTAURANT',
      'This account does not work at this restaurant. Sign in on your own restaurant’s website.',
    );
  }
  return member.restaurantId;
}

export async function login(req: Request, input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, passwordHash: true, platformRole: true, isActive: true, deletedAt: true },
  });

  if (!user || user.deletedAt) {
    await bcrypt.compare(input.password, await getDummyHash());
    throw invalidCredentials();
  }
  if (!(await bcrypt.compare(input.password, user.passwordHash))) throw invalidCredentials();
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
  const site = await signInPlace(user.id, user.platformRole, input.restaurant);

  // Everything after the password check is independent, so it runs in parallel: one database round trip of
  // waiting instead of five (the region is far away, ~90 ms each).
  const now = new Date();
  const [, , tokens, me] = await Promise.all([
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: now } }),
    // housekeeping: drop this user's expired refresh tokens
    prisma.refreshToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: now } } }),
    issueTokens(user.id, site ? null : user.platformRole, site),
    getMe(user.id, site),
  ]);
  await logActivity(req, {
    actorId: user.id,
    ...soleWorkplace(
      me.platformRole,
      site ? me.memberships.filter((m) => m.restaurantId === site) : me.memberships,
    ),
    action: 'auth.login',
    entityType: 'User',
    entityId: user.id,
    meta: { userAgent: req.get('user-agent') ?? null },
  });

  // getMe ran alongside the update, so report this sign-in as the last one (as before).
  return { tokens, me: { ...me, lastLoginAt: now.toISOString() } };
}

/**
 * Rotates a refresh token. Returns null tokens for a benign race (token rotated moments ago by
 * another tab — the browser already holds the new cookies). Reuse after the grace window
 * revokes every refresh token of the user.
 *
 * Token lifecycle: rotation only sets revokedAt (the row stays, so a replay is recognised as reuse).
 * Every explicit sign-out (logout, password change, reuse detected, disabled account) DELETES rows,
 * so those tokens are simply unknown and can never hit the grace path.
 */
export async function refresh(req: Request, rawToken: string): Promise<IssuedTokens | null> {
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      restaurantId: true,
      user: { select: { platformRole: true, isActive: true, deletedAt: true } },
    },
  });
  if (!row) throw AppError.unauthorized('Invalid session');

  const now = Date.now();
  if (row.revokedAt) {
    if (now - row.revokedAt.getTime() <= REFRESH_REUSE_GRACE_MS) return null;
    await prisma.refreshToken.deleteMany({ where: { userId: row.userId } });
    logger.warn({ userId: row.userId }, 'Refresh token reuse detected; all sessions revoked');
    await logActivity(req, {
      actorId: row.userId,
      action: 'auth.refreshReuse',
      entityType: 'User',
      entityId: row.userId,
    });
    throw AppError.unauthorized('Session expired, please log in again');
  }
  if (row.expiresAt.getTime() <= now)
    throw AppError.unauthorized('Session expired, please log in again');

  if (!row.user.isActive || row.user.deletedAt) {
    await prisma.refreshToken.deleteMany({ where: { userId: row.userId } });
    throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
  }

  // Sessions from before staff signed in on their restaurant's website (2026-12-24) aren't tied to a restaurant:
  // restaurant staff sign in again there.
  if (!row.restaurantId && !row.user.platformRole) {
    await prisma.refreshToken.deleteMany({ where: { userId: row.userId } });
    throw new AppError(
      401,
      'USE_RESTAURANT_SITE',
      'Please sign in again on your restaurant’s website',
    );
  }

  // Revoke-then-issue; the revokedAt: null condition makes concurrent rotations safe.
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) return null;

  return row.restaurantId
    ? issueTokens(row.userId, null, row.restaurantId)
    : issueTokens(row.userId, row.user.platformRole);
}

export async function logout(req: Request, rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashRefreshToken(rawToken);
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    select: {
      userId: true,
      user: {
        select: {
          platformRole: true,
          memberships: { where: { isActive: true }, select: { restaurantId: true, role: true } },
        },
      },
    },
  });
  if (!row) return;
  const { count } = await prisma.refreshToken.deleteMany({ where: { tokenHash } });
  if (count === 0) return;
  await logActivity(req, {
    actorId: row.userId,
    ...soleWorkplace(row.user.platformRole, row.user.memberships),
    action: 'auth.logout',
    entityType: 'User',
    entityId: row.userId,
  });
}

/** Verifies the current password, sets the new one, signs out every other session. */
export async function changePassword(req: Request, userId: string, input: ChangePasswordInput) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, isActive: true },
    select: { id: true, passwordHash: true, platformRole: true },
  });
  if (!user) throw AppError.unauthorized('Account not found or disabled');
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw new AppError(400, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_COST);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.refreshToken.deleteMany({ where: { userId: user.id } });
    await logActivity(
      req,
      { action: 'auth.changePassword', entityType: 'User', entityId: user.id },
      tx,
    );
  });

  // Stay tied to the same restaurant as the session that changed the password.
  const site = req.auth?.site ?? null;
  return site ? issueTokens(user.id, null, site) : issueTokens(user.id, user.platformRole);
}
