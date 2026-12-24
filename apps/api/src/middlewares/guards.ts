import { canAny, type Permission, type PlatformRole, type RestaurantRole } from '@scanzaa/shared';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { named } from '../utils/named';
import { prisma } from '../lib/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

/** Platform roles that pass every restaurant guard (SCANZAA.md Prompt 4). */
const PLATFORM_ADMINS: readonly PlatformRole[] = ['SUPER_ADMIN', 'ADMIN'];

function requireAuth(req: Request) {
  if (!req.auth) throw AppError.unauthorized();
  return req.auth;
}

/** Allows only users whose platformRole is one of `roles`. Use after authenticate. */
export function requirePlatformRole(...roles: PlatformRole[]): RequestHandler {
  return named('requirePlatformRole', (req: Request, _res: Response, next: NextFunction) => {
    const auth = requireAuth(req);
    if (!auth.platformRole || !roles.includes(auth.platformRole)) {
      next(AppError.forbidden());
      return;
    }
    next();
  });
}

/**
 * Reads :rid and requires an active membership in that restaurant with one of `roles`
 * (any role when none given). SUPER_ADMIN and ADMIN always pass.
 * Sets req.auth.restaurantId and req.auth.restaurantRole.
 */
export function requireRestaurantRole(...roles: RestaurantRole[]): RequestHandler {
  return named(
    'requireRestaurantRole',
    asyncHandler(async (req, _res, next) => {
      const auth = requireAuth(req);
      const rid = req.params.rid;
      if (typeof rid !== 'string' || rid.length === 0) {
        throw AppError.badRequest('Missing restaurant id');
      }

      // A session signed in on one restaurant's website only works for that restaurant.
      if (auth.site && auth.site !== rid) {
        throw AppError.forbidden('You are signed in for another restaurant');
      }

      if (auth.platformRole && PLATFORM_ADMINS.includes(auth.platformRole)) {
        auth.restaurantId = rid;
        next();
        return;
      }

      const member = await prisma.restaurantMember.findFirst({
        where: {
          userId: auth.userId,
          restaurantId: rid,
          isActive: true,
          ...(roles.length > 0 ? { role: { in: roles } } : {}),
          user: { isActive: true, deletedAt: null },
          restaurant: { deletedAt: null },
        },
        select: { role: true },
      });
      if (!member) throw AppError.forbidden('You do not have access to this restaurant');

      auth.restaurantId = rid;
      auth.restaurantRole = member.role;
      next();
    }),
  );
}

/**
 * Checks the permission matrix (packages/shared/permissions.ts) against the user's platform role
 * and, on restaurant routes, the restaurant role set by requireRestaurantRole.
 * "Own"-scoped cells (OWN_SCOPED) must still be filtered in the service.
 * Several permissions = any of them is enough (e.g. billing settings: read by whoever bills or configures).
 */
export function requirePermission(...permissions: [Permission, ...Permission[]]): RequestHandler {
  return named('requirePermission', (req: Request, _res: Response, next: NextFunction) => {
    const auth = requireAuth(req);
    const roles = [auth.platformRole, auth.restaurantRole];
    if (!permissions.some((p) => canAny(roles, p))) {
      next(AppError.forbidden());
      return;
    }
    next();
  });
}
