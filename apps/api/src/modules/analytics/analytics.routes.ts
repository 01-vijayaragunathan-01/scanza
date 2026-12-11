import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requireRestaurantRole } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './analytics.controller';
import { analyticsParamSchema, analyticsSummaryQuerySchema } from './analytics.schema';

/**
 * /restaurants/:rid/analytics — the restaurant Overview. Owners and managers of this restaurant, plus platform
 * admins (requireRestaurantRole lets them through); waiters and chefs have their own screens.
 */
export const analyticsRoutes: Router = Router({ mergeParams: true });

analyticsRoutes.get(
  '/summary',
  authenticate,
  validate({ params: analyticsParamSchema }),
  requireRestaurantRole('OWNER', 'MANAGER'),
  validate({ query: analyticsSummaryQuerySchema }),
  asyncHandler(ctrl.summary),
);
