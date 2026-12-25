import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './staff.controller';
import {
  createStaffSchema,
  listStaffQuerySchema,
  staffMemberParamSchema,
  staffParamSchema,
  staffStatsQuerySchema,
  updateStaffSchema,
} from './staff.schema';

/**
 * /restaurants/:rid/staff. Baseline permission staff.crewManage (OWNER, MANAGER, admins);
 * which roles an actor may add/edit is checked per target in the service (canManageStaffRole).
 * Rule 14 order: authenticate → restaurant role → permission, then validate the body/query.
 */
export const staffRoutes: Router = Router({ mergeParams: true });

const restaurant = [validate({ params: staffParamSchema }), requireRestaurantRole()];
const member = [validate({ params: staffMemberParamSchema }), requireRestaurantRole()];
const manage = requirePermission(Permission.STAFF_CREW_MANAGE);

staffRoutes.use(authenticate);

staffRoutes.get(
  '/',
  ...restaurant,
  manage,
  validate({ query: listStaffQuerySchema }),
  asyncHandler(ctrl.list),
);
staffRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createStaffSchema }),
  asyncHandler(ctrl.create),
);
staffRoutes.patch(
  '/:memberId',
  ...member,
  manage,
  validate({ body: updateStaffSchema }),
  asyncHandler(ctrl.update),
);
staffRoutes.delete('/:memberId', ...member, manage, asyncHandler(ctrl.remove));
// A new temporary password (who may reset whom is checked in the service).
staffRoutes.post('/:memberId/reset-password', ...member, manage, asyncHandler(ctrl.resetPassword));
// Waiters may read their own stats (reports.waiter, own-scoped in the service).
staffRoutes.get(
  '/:memberId/stats',
  ...member,
  requirePermission(Permission.REPORTS_WAITER),
  validate({ query: staffStatsQuerySchema }),
  asyncHandler(ctrl.stats),
);
