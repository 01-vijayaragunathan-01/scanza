import type { Prisma } from '@prisma/client';
import { diffChanges, type Role } from '@scanzaa/shared';
import type { Request } from 'express';
import { emitPlatformActivity } from '../sockets/events';
import { logger } from './logger';
import { prisma } from './prisma';

export type ActivityInput = {
  /** Dotted verb, e.g. "restaurant.create", "dish.update", "auth.login". */
  action: string;
  entityType: string;
  entityId?: string | null;
  restaurantId?: string | null;
  meta?: Prisma.InputJsonValue;
  /** Defaults to the authenticated user (req.auth.userId). Needed for login, before req.auth exists. */
  actorId?: string;
  /** Defaults to the role on the request (restaurant role first). Needed for login / logout. */
  actorRole?: Role | null;
};

/**
 * Old → new for `meta.diff`. Only fields in `after` are compared, so a partial update lists just its own changes;
 * `whole: true` when `after` replaces everything (a field that is gone then counts as removed).
 */
export function diffOf(
  before: object,
  after: object,
  { whole = false } = {},
): Prisma.InputJsonValue {
  // Through JSON first: dates become text and undefined disappears, as they will be stored.
  const b = JSON.parse(JSON.stringify(before)) as Record<string, unknown>;
  const a = JSON.parse(JSON.stringify(after)) as Record<string, unknown>;
  if (whole) return diffChanges(b, a) as unknown as Prisma.InputJsonValue;
  const old = Object.fromEntries(Object.keys(a).map((k) => [k, b[k]]));
  return diffChanges(old, a) as unknown as Prisma.InputJsonValue;
}

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * Writes an ActivityLog row (SCANZAA.md Rule 7) and emits activity:new for live admin views.
 * Pass `db` = the transaction client to log atomically with the change.
 */
export async function logActivity(req: Request, input: ActivityInput, db: Db = prisma) {
  const actorId = input.actorId ?? req.auth?.userId;
  if (!actorId) {
    logger.warn({ action: input.action }, 'logActivity called without an actor; skipped');
    return null;
  }
  const row = await db.activityLog.create({
    data: {
      actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      restaurantId: input.restaurantId ?? null,
      ...(input.meta !== undefined ? { meta: input.meta } : {}),
      ip: req.ip ?? null,
      actorRole:
        input.actorRole !== undefined
          ? input.actorRole
          : (req.auth?.restaurantRole ?? req.auth?.platformRole ?? null),
    },
  });
  // Prompt 11 note: when called inside a transaction this fires before commit; acceptable for a feed.
  emitPlatformActivity({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    restaurantId: row.restaurantId,
    actorId: row.actorId,
    createdAt: row.createdAt.toISOString(),
  });
  return row;
}
