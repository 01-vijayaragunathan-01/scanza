import type { PlatformRole, PlatformUserDto, PlatformUserWithTempPassword } from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { BCRYPT_COST } from '../../config/auth';
import { diffOf, logActivity } from '../../lib/activity';
import { generateTempPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import type {
  CreatePlatformUserInput,
  ListPlatformUsersQuery,
  UpdatePlatformUserInput,
} from './users.schema';

const userSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  platformRole: true,
  isActive: true,
  mustChangePassword: true,
  lastLoginAt: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toDto(u: UserRow): PlatformUserDto {
  return {
    ...u,
    platformRole: u.platformRole as PlatformRole,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

const actorId = (req: Request) => req.auth!.userId;

/** Platform users only (platformRole set), never soft-deleted ones. */
async function findPlatformUser(id: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const user = await db.user.findFirst({
    where: { id, platformRole: { not: null }, deletedAt: null },
    select: userSelect,
  });
  if (!user) throw AppError.notFound('User not found');
  return user;
}

/** Rule: there must always be at least one active SUPER_ADMIN besides `excludeId`. */
async function assertAnotherActiveSuperAdmin(db: Prisma.TransactionClient, excludeId: string) {
  const others = await db.user.count({
    where: { platformRole: 'SUPER_ADMIN', isActive: true, deletedAt: null, id: { not: excludeId } },
  });
  if (others === 0) {
    throw AppError.conflict('There must always be at least one active Super Admin');
  }
}

export async function listUsers(query: ListPlatformUsersQuery) {
  const where: Prisma.UserWhereInput = {
    platformRole: query.role ?? { not: null },
    deletedAt: null,
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: { createdAt: 'desc' },
      ...pageArgs(query),
    }),
    prisma.user.count({ where }),
  ]);
  return { items: rows.map(toDto), meta: pageMeta(query, total) };
}

export async function getUser(id: string) {
  return toDto(await findPlatformUser(id));
}

export async function createUser(
  req: Request,
  input: CreatePlatformUserInput,
): Promise<PlatformUserWithTempPassword> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { deletedAt: true },
  });
  if (existing) {
    throw AppError.conflict(
      existing.deletedAt
        ? 'This email belongs to a deleted user'
        : 'A user with this email already exists',
    );
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_COST);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        platformRole: input.platformRole,
        passwordHash,
        mustChangePassword: true,
        createdById: actorId(req),
      },
      select: userSelect,
    });
    await logActivity(
      req,
      {
        action: 'user.create',
        entityType: 'User',
        entityId: created.id,
        meta: { name: created.name, email: created.email, platformRole: input.platformRole },
      },
      tx,
    );
    return created;
  });
  return { user: toDto(user), tempPassword };
}

export async function updateUser(req: Request, id: string, input: UpdatePlatformUserInput) {
  const isSelf = id === actorId(req);
  if (isSelf && input.isActive === false)
    throw AppError.badRequest("You can't deactivate yourself");
  if (isSelf && input.platformRole) throw AppError.badRequest("You can't change your own role");

  const user = await prisma.$transaction(async (tx) => {
    const target = await findPlatformUser(id, tx);
    const losesSuperAdmin =
      target.platformRole === 'SUPER_ADMIN' &&
      target.isActive &&
      (input.isActive === false || input.platformRole !== undefined);
    if (losesSuperAdmin) await assertAnotherActiveSuperAdmin(tx, id);

    const updated = await tx.user.update({ where: { id }, data: input, select: userSelect });
    // Deactivation or a role change signs the user out (refresh tokens gone; access expires ≤15 min).
    if (input.isActive === false || input.platformRole) {
      await tx.refreshToken.deleteMany({ where: { userId: id } });
    }
    await logActivity(
      req,
      {
        action: 'user.update',
        entityType: 'User',
        entityId: id,
        meta: { name: target.name, email: target.email, diff: diffOf(target, input) },
      },
      tx,
    );
    return updated;
  });
  return toDto(user);
}

export async function resetPassword(
  req: Request,
  id: string,
): Promise<PlatformUserWithTempPassword> {
  if (id === actorId(req)) {
    throw AppError.badRequest('Use change password for your own account');
  }
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_COST);
  const user = await prisma.$transaction(async (tx) => {
    const target = await findPlatformUser(id, tx);
    const updated = await tx.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true },
      select: userSelect,
    });
    await tx.refreshToken.deleteMany({ where: { userId: id } });
    await logActivity(
      req,
      {
        action: 'user.resetPassword',
        entityType: 'User',
        entityId: id,
        meta: { name: target.name, email: target.email },
      },
      tx,
    );
    return updated;
  });
  return { user: toDto(user), tempPassword };
}

/** Soft delete: keeps the row (activity history, leads) but blocks login. */
export async function deleteUser(req: Request, id: string) {
  if (id === actorId(req)) throw AppError.badRequest("You can't delete yourself");
  await prisma.$transaction(async (tx) => {
    const target = await findPlatformUser(id, tx);
    if (target.platformRole === 'SUPER_ADMIN' && target.isActive) {
      await assertAnotherActiveSuperAdmin(tx, id);
    }
    await tx.user.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
    await tx.refreshToken.deleteMany({ where: { userId: id } });
    await logActivity(
      req,
      {
        action: 'user.delete',
        entityType: 'User',
        entityId: id,
        meta: { name: target.name, email: target.email },
      },
      tx,
    );
  });
}
