import { isOwnScoped, Permission, type ActivityDto } from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { AuthContext } from '../../types/express';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { prisma } from '../../lib/prisma';
import type { ListActivityQuery } from './activity.schema';

/** Activity log. SUPER_ADMIN sees everything; ADMIN only their own actions (Part 5 "own"). */
export async function listActivity(auth: AuthContext, query: ListActivityQuery) {
  const ownOnly = isOwnScoped(auth.platformRole, Permission.ACTIVITY_VIEW);
  const actorId = ownOnly ? auth.userId : query.actorId;

  const where: Prisma.ActivityLogWhereInput = {
    ...(actorId ? { actorId } : {}),
    ...(query.action ? { action: { startsWith: query.action } } : {}),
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
      include: { actor: { select: { id: true, name: true, email: true, platformRole: true } } },
      ...pageArgs(query),
    }),
    prisma.activityLog.count({ where }),
  ]);

  const items: ActivityDto[] = rows.map((r) => ({
    id: r.id,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    restaurantId: r.restaurantId,
    meta: r.meta,
    ip: r.ip,
    createdAt: r.createdAt.toISOString(),
    actor: r.actor,
  }));
  return { items, meta: pageMeta(query, total) };
}
