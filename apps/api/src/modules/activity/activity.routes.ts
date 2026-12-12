import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './activity.controller';
import { listActivityQuerySchema } from './activity.schema';

/** /platform/activity — SUPER_ADMIN (all) and ADMIN (own). */
export const activityRoutes: Router = Router();

activityRoutes.get(
  '/',
  authenticate,
  requirePermission(Permission.ACTIVITY_VIEW),
  validate({ query: listActivityQuerySchema }),
  asyncHandler(ctrl.list),
);
