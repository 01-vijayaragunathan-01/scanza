import {
  isOwnScoped,
  Permission,
  PlatformRole,
  type ActivityDto,
  type ListActivityQuery as Query,
  type RestaurantRole,
  type Role,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { AuthContext } from '../../types/express';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { prisma } from '../../lib/prisma';
import type { ListActivityQuery } from './activity.schema';

/**
 * The role the person had when they did it. Records from before 2026-12-20 have no role: those go by the role the
 * person has now.
 */
function roleFilter(role: NonNullable<Query['role']>): Prisma.ActivityLogWhereInput {
  const now: Prisma.UserWhereInput =
    role in PlatformRole
      ? { platformRole: role as PlatformRole }
      : { platformRole: null, memberships: { some: { role: role as RestaurantRole } } };
  return { OR: [{ actorRole: role }, { actorRole: null, actor: now }] };
}

/** Activity log. SUPER_ADMIN sees everything; ADMIN only their own actions (Part 5 "own"). */
export async function listActivity(auth: AuthContext, query: ListActivityQuery) {
  const ownOnly = isOwnScoped(auth.platformRole, Permission.ACTIVITY_VIEW);
  const actorId = ownOnly ? auth.userId : query.actorId;

  const where: Prisma.ActivityLogWhereInput = {
    ...(actorId ? { actorId } : {}),
    // "order" is the group order.* (not orderItem.*); "order.status" or "order." work as a plain prefix.
    ...(query.action
      ? { action: { startsWith: query.action.includes('.') ? query.action : `${query.action}.` } }
      : {}),
    ...(query.role ? roleFilter(query.role) : {}),
    ...(query.who
      ? {
          actor: {
            OR: [
              { name: { contains: query.who, mode: 'insensitive' as const } },
              { email: { contains: query.who, mode: 'insensitive' as const } },
            ],
          },
        }
      : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.restaurantId ? { restaurantId: query.restaurantId } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {}),
          },
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            platformRole: true,
            memberships: { select: { restaurantId: true, role: true } },
          },
        },
      },
      ...pageArgs(query),
    }),
    prisma.activityLog.count({ where }),
  ]);

  // restaurantId is a plain column (it outlives a deleted restaurant), so names come from a second lookup.
  const ids = [...new Set(rows.flatMap((r) => (r.restaurantId ? [r.restaurantId] : [])))];
  const restaurants = ids.length
    ? await prisma.restaurant.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    : [];
  const names = new Map(restaurants.map((r) => [r.id, r.name]));
  const roleNow = (a: (typeof rows)[number]['actor'], restaurantId: string | null): Role | null =>
    a.platformRole ??
    (restaurantId
      ? a.memberships.find((m) => m.restaurantId === restaurantId)
      : a.memberships.length === 1
        ? a.memberships[0]
        : undefined
    )?.role ??
    null;

  const items: ActivityDto[] = rows.map((r) => ({
    id: r.id,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    restaurantId: r.restaurantId,
    restaurantName: r.restaurantId ? (names.get(r.restaurantId) ?? null) : null,
    actorRole: (r.actorRole as Role | null) ?? roleNow(r.actor, r.restaurantId),
    meta: r.meta,
    ip: r.ip,
    createdAt: r.createdAt.toISOString(),
    actor: {
      id: r.actor.id,
      name: r.actor.name,
      email: r.actor.email,
      platformRole: r.actor.platformRole,
    },
  }));
  return { items, meta: pageMeta(query, total) };
}
