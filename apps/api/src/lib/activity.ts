import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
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
};

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * Writes an ActivityLog row (RENZA.md Rule 7). Pass `db` = the transaction client to log
 * atomically with the change. Socket fan-out to platform:admins is added in Prompts 5/11.
 */
export async function logActivity(req: Request, input: ActivityInput, db: Db = prisma) {
  const actorId = input.actorId ?? req.auth?.userId;
  if (!actorId) {
    logger.warn({ action: input.action }, 'logActivity called without an actor; skipped');
    return null;
  }
  return db.activityLog.create({
    data: {
      actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      restaurantId: input.restaurantId ?? null,
      ...(input.meta !== undefined ? { meta: input.meta } : {}),
      ip: req.ip ?? null,
    },
  });
}
