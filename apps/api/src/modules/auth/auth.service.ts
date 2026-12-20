import type { AuthMe, PlatformRole, RestaurantRole } from '@scanzaa/shared';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { BCRYPT_COST, REFRESH_REUSE_GRACE_MS } from '../../config/auth';
import { logActivity } from '../../lib/activity';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from '../../lib/tokens';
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
): Promise<IssuedTokens> {
  const refresh = generateRefreshToken();
  await prisma.refreshToken.create({
    data: { userId, tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt },
  });
  return { accessToken: signAccessToken({ userId, platformRole }), refreshToken: refresh.token };
}

export async function getMe(userId: string): Promise<AuthMe> {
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

  return {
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

  // Everything after the password check is independent, so it runs in parallel: one database round trip of
  // waiting instead of five (the region is far away, ~90 ms each).
  const now = new Date();
  const [, , tokens, me] = await Promise.all([
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: now } }),
    // housekeeping: drop this user's expired refresh tokens
    prisma.refreshToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: now } } }),
    issueTokens(user.id, user.platformRole),
    getMe(user.id),
  ]);
  await logActivity(req, {
    actorId: user.id,
    ...soleWorkplace(me.platformRole, me.memberships),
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

  // Revoke-then-issue; the revokedAt: null condition makes concurrent rotations safe.
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) return null;

  return issueTokens(row.userId, row.user.platformRole);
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

  return issueTokens(user.id, user.platformRole);
}
