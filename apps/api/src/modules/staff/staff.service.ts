import {
  assignableRestaurantRoles,
  canManageStaffRole,
  isOwnScoped,
  Permission,
  type CreateStaffResult,
  type StaffPasswordResetResult,
  type RestaurantRole,
  type StaffMemberDto,
  type StaffStatsDto,
} from '@scanzaa/shared';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { BCRYPT_COST } from '../../config/auth';
import { diffOf, logActivity } from '../../lib/activity';
import { generateTempPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { rangeStart } from '../../utils/time';
import type {
  CreateStaffInput,
  ListStaffQuery,
  StaffStatsQuery,
  UpdateStaffInput,
} from './staff.schema';

const memberSelect = {
  id: true,
  userId: true,
  restaurantId: true,
  role: true,
  isActive: true,
  createdAt: true,
  user: {
    select: { name: true, email: true, phone: true, mustChangePassword: true, lastLoginAt: true },
  },
} satisfies Prisma.RestaurantMemberSelect;

type MemberRow = Prisma.RestaurantMemberGetPayload<{ select: typeof memberSelect }>;
type Db = Prisma.TransactionClient | typeof prisma;

function toDto(m: MemberRow): StaffMemberDto {
  return {
    id: m.id,
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    phone: m.user.phone,
    role: m.role,
    isActive: m.isActive,
    mustChangePassword: m.user.mustChangePassword,
    lastLoginAt: m.user.lastLoginAt?.toISOString() ?? null,
    joinedAt: m.createdAt.toISOString(),
  };
}

const canManage = (auth: AuthContext, role: RestaurantRole) =>
  canManageStaffRole(auth.platformRole, auth.restaurantRole, role);
const canAssign = (auth: AuthContext, role: RestaurantRole) =>
  assignableRestaurantRoles(auth.platformRole, auth.restaurantRole).includes(role);

/** Membership in THIS restaurant (tenant isolation: a member id from another restaurant is a 404). */
async function findMember(restaurantId: string, memberId: string, db: Db = prisma) {
  const m = await db.restaurantMember.findFirst({
    where: { id: memberId, restaurantId, user: { deletedAt: null } },
    select: memberSelect,
  });
  if (!m) throw AppError.notFound('Staff member not found');
  return m;
}

async function assertRestaurantExists(restaurantId: string) {
  const ok = await prisma.restaurant.count({ where: { id: restaurantId, deletedAt: null } });
  if (!ok) throw AppError.notFound('Restaurant not found');
}

/** A restaurant must always keep at least one active OWNER. */
async function assertAnotherActiveOwner(db: Db, restaurantId: string, excludeMemberId: string) {
  const others = await db.restaurantMember.count({
    where: {
      restaurantId,
      role: 'OWNER',
      isActive: true,
      id: { not: excludeMemberId },
      user: { isActive: true, deletedAt: null },
    },
  });
  if (others === 0)
    throw AppError.conflict('A restaurant must always have at least one active owner');
}

export async function listStaff(restaurantId: string, query: ListStaffQuery) {
  const where: Prisma.RestaurantMemberWhereInput = {
    restaurantId,
    ...(query.role ? { role: query.role } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    user: {
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    },
  };
  const [rows, total] = await Promise.all([
    prisma.restaurantMember.findMany({
      where,
      select: memberSelect,
      orderBy: [{ role: 'asc' }, { user: { name: 'asc' } }],
      ...pageArgs(query),
    }),
    prisma.restaurantMember.count({ where }),
  ]);
  return { items: rows.map(toDto), meta: pageMeta(query, total) };
}

/**
 * Adds a member. New email → new account with a temp password (shown once).
 * Existing restaurant-only account → linked (no password change). Scanzaa team / deleted / disabled
 * accounts and existing members are refused.
 */
export async function createStaff(
  req: Request,
  restaurantId: string,
  input: CreateStaffInput,
): Promise<CreateStaffResult> {
  const auth = req.auth!;
  if (!canAssign(auth, input.role))
    throw AppError.forbidden(`You can't add a ${input.role.toLowerCase()}`);
  await assertRestaurantExists(restaurantId);

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      platformRole: true,
      isActive: true,
      deletedAt: true,
      memberships: { where: { restaurantId }, select: { id: true, isActive: true } },
    },
  });
  if (existing) {
    if (existing.deletedAt) throw AppError.conflict('This email belongs to a deleted account');
    if (existing.platformRole)
      throw AppError.conflict('This email belongs to a Scanzaa team account');
    if (!existing.isActive) throw AppError.conflict('This account is disabled');
    const membership = existing.memberships[0];
    if (membership) {
      throw AppError.conflict(
        membership.isActive
          ? 'This person is already on your staff'
          : 'This person is a deactivated member — reactivate them instead',
        { memberId: membership.id, isActive: membership.isActive },
      );
    }
  }

  const tempPassword = existing ? null : generateTempPassword();
  const passwordHash = tempPassword ? await bcrypt.hash(tempPassword, BCRYPT_COST) : null;

  const member = await prisma.$transaction(async (tx) => {
    const userId =
      existing?.id ??
      (
        await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            phone: input.phone ?? null,
            passwordHash: passwordHash!,
            mustChangePassword: true,
            createdById: auth.userId,
          },
          select: { id: true },
        })
      ).id;
    const created = await tx.restaurantMember.create({
      data: { userId, restaurantId, role: input.role },
      select: { id: true },
    });
    await logActivity(
      req,
      {
        action: 'staff.create',
        entityType: 'RestaurantMember',
        entityId: created.id,
        restaurantId,
        meta: { name: input.name, email: input.email, role: input.role, isNewUser: !existing },
      },
      tx,
    );
    return findMember(restaurantId, created.id, tx);
  });

  return { member: toDto(member), isNewUser: !existing, tempPassword };
}

export async function updateStaff(
  req: Request,
  restaurantId: string,
  memberId: string,
  input: UpdateStaffInput,
) {
  const auth = req.auth!;
  const target = await findMember(restaurantId, memberId);
  const isSelf = target.userId === auth.userId;

  if (!canManage(auth, target.role))
    throw AppError.forbidden(`You can't edit a ${target.role.toLowerCase()}`);

  const roleChange = input.role !== undefined && input.role !== target.role;
  if (roleChange) {
    if (isSelf) throw AppError.badRequest("You can't change your own role");
    if (!canAssign(auth, input.role!))
      throw AppError.forbidden(`You can't make someone a ${input.role!.toLowerCase()}`);
  }
  if (input.isActive === false && isSelf)
    throw AppError.badRequest("You can't deactivate yourself");

  const emailChange = input.email !== undefined && input.email !== target.user.email;
  if (emailChange) {
    const allowed =
      auth.platformRole === 'SUPER_ADMIN' ||
      auth.platformRole === 'ADMIN' ||
      auth.restaurantRole === 'OWNER';
    if (!allowed)
      throw AppError.forbidden('Only the owner or the Scanzaa team can change an email');
    const taken = await prisma.user.count({
      where: { email: input.email, id: { not: target.userId } },
    });
    if (taken) throw AppError.conflict('This email is already used by another account');
  }
  const profileChange = input.name !== undefined || input.phone !== undefined || emailChange;
  if (profileChange && !isSelf) {
    // The account may work at other restaurants too; only edit it when this restaurant owns it alone.
    const elsewhere = await prisma.restaurantMember.count({
      where: { userId: target.userId, restaurantId: { not: restaurantId } },
    });
    if (elsewhere > 0) {
      throw AppError.conflict(
        'This person also works at another restaurant; they can update their own name, email and phone',
      );
    }
  }

  const losesOwner =
    target.role === 'OWNER' &&
    target.isActive &&
    (input.isActive === false || (roleChange && input.role !== 'OWNER'));

  const member = await prisma.$transaction(async (tx) => {
    if (losesOwner) await assertAnotherActiveOwner(tx, restaurantId, memberId);
    if (input.role !== undefined || input.isActive !== undefined) {
      await tx.restaurantMember.update({
        where: { id: memberId },
        data: {
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    }
    if (profileChange) {
      await tx.user.update({
        where: { id: target.userId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(emailChange ? { email: input.email } : {}),
        },
      });
      // A new sign-in email: their open sessions end (they sign in again with the new one).
      if (emailChange && !isSelf) {
        await tx.refreshToken.deleteMany({ where: { userId: target.userId } });
      }
    }
    await logActivity(
      req,
      {
        action: 'staff.update',
        entityType: 'RestaurantMember',
        entityId: memberId,
        restaurantId,
        meta: {
          name: target.user.name,
          email: target.user.email,
          diff: diffOf(
            {
              role: target.role,
              isActive: target.isActive,
              name: target.user.name,
              email: target.user.email,
              phone: target.user.phone,
            },
            input,
          ),
        },
      },
      tx,
    );
    return findMember(restaurantId, memberId, tx);
  });
  return toDto(member);
}

/**
 * A new temporary password for a staff member who forgot theirs or never received the first one. Same rules as
 * editing them (an owner: anyone; a manager: waiters, chefs, cashiers; the Scanzaa team: anyone). Their open
 * sessions end and they must choose a new password at the next sign-in. An account that also works at another
 * restaurant can only be reset by the Scanzaa team, so one restaurant can't take over another's staff account.
 */
export async function resetStaffPassword(
  req: Request,
  restaurantId: string,
  memberId: string,
): Promise<StaffPasswordResetResult> {
  const auth = req.auth!;
  const target = await findMember(restaurantId, memberId);
  if (target.userId === auth.userId) {
    throw AppError.badRequest('Use “Change password” for your own account');
  }
  if (!canManage(auth, target.role)) {
    throw AppError.forbidden(`You can't reset a ${target.role.toLowerCase()}'s password`);
  }
  if (!target.isActive) throw AppError.conflict('Activate this person first');
  const isTeam = auth.platformRole === 'SUPER_ADMIN' || auth.platformRole === 'ADMIN';
  if (!isTeam) {
    const elsewhere = await prisma.restaurantMember.count({
      where: { userId: target.userId, restaurantId: { not: restaurantId } },
    });
    if (elsewhere > 0) {
      throw AppError.conflict(
        'This person also works at another restaurant; ask the Scanzaa team to reset their password',
      );
    }
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_COST);
  const member = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.userId },
      data: { passwordHash, mustChangePassword: true },
    });
    await tx.refreshToken.deleteMany({ where: { userId: target.userId } });
    await logActivity(
      req,
      {
        action: 'staff.resetPassword',
        entityType: 'RestaurantMember',
        entityId: memberId,
        restaurantId,
        meta: { name: target.user.name, email: target.user.email, role: target.role },
      },
      tx,
    );
    return findMember(restaurantId, memberId, tx);
  });
  return { member: toDto(member), tempPassword };
}

/** DELETE = deactivate the membership (the account and its history stay). */
export async function deactivateStaff(req: Request, restaurantId: string, memberId: string) {
  const auth = req.auth!;
  const target = await findMember(restaurantId, memberId);
  if (target.userId === auth.userId) throw AppError.badRequest("You can't remove yourself");
  if (!canManage(auth, target.role))
    throw AppError.forbidden(`You can't remove a ${target.role.toLowerCase()}`);
  if (!target.isActive) return toDto(target);

  const member = await prisma.$transaction(async (tx) => {
    if (target.role === 'OWNER') await assertAnotherActiveOwner(tx, restaurantId, memberId);
    await tx.restaurantMember.update({ where: { id: memberId }, data: { isActive: false } });
    await logActivity(
      req,
      {
        action: 'staff.deactivate',
        entityType: 'RestaurantMember',
        entityId: memberId,
        restaurantId,
        meta: { name: target.user.name, email: target.user.email, role: target.role },
      },
      tx,
    );
    return findMember(restaurantId, memberId, tx);
  });
  return toDto(member);
}

/**
 * Waiter performance: orders taken (by waiterId), served (by servedById/servedAt) and the average
 * PLACED → SERVED time. A WAITER may only read their own stats (Part 5 "own").
 */
export async function getStaffStats(
  auth: AuthContext,
  restaurantId: string,
  memberId: string,
  query: StaffStatsQuery,
): Promise<StaffStatsDto> {
  const target = await findMember(restaurantId, memberId);
  if (
    isOwnScoped(auth.restaurantRole, Permission.REPORTS_WAITER) &&
    target.userId !== auth.userId
  ) {
    throw AppError.forbidden('You can only see your own stats');
  }

  const now = new Date();
  const from = rangeStart(query.range, now);
  const takenWhere: Prisma.OrderWhereInput = {
    restaurantId,
    waiterId: target.userId,
    createdAt: { gte: from, lte: now },
  };

  const [taken, cancelled, served] = await Promise.all([
    prisma.order.aggregate({
      where: { ...takenWhere, status: { not: 'CANCELLED' } },
      _count: { _all: true },
      _sum: { totalPaise: true },
    }),
    prisma.order.count({ where: { ...takenWhere, status: 'CANCELLED' } }),
    prisma.$queryRaw<{ served: number; avg_seconds: number | null }[]>(Prisma.sql`
      SELECT COUNT(*)::int AS served,
             AVG(EXTRACT(EPOCH FROM ("servedAt" - "createdAt")))::float8 AS avg_seconds
      FROM "Order"
      WHERE "restaurantId" = ${restaurantId}
        AND "servedById" = ${target.userId}
        AND "servedAt" >= ${from} AND "servedAt" <= ${now}`),
  ]);

  const servedRow = served[0] ?? { served: 0, avg_seconds: null };
  return {
    memberId: target.id,
    userId: target.userId,
    range: query.range,
    from: from.toISOString(),
    to: now.toISOString(),
    ordersTaken: taken._count._all,
    ordersCancelled: cancelled,
    takenValuePaise: taken._sum.totalPaise ?? 0,
    ordersServed: servedRow.served,
    avgServeMinutes:
      servedRow.avg_seconds === null ? null : Math.round((servedRow.avg_seconds / 60) * 10) / 10,
  };
}
