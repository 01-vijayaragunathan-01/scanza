import {
  insightsQuerySchema,
  insightsRestaurantParamSchema,
  Permission,
  recordViewsSchema,
} from '@scanzaa/shared';
import { ipKeyGenerator } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission } from '../../middlewares/guards';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './insights.controller';

/** /platform/insights — dish views and order counts per restaurant and per dish. Super Admin only (Prompt 33). */
export const insightsRoutes: Router = Router();
const superAdmin = requirePermission(Permission.INSIGHTS_VIEW);
insightsRoutes.get(
  '/',
  authenticate,
  superAdmin,
  validate({ query: insightsQuerySchema }),
  asyncHandler(ctrl.restaurants),
);
insightsRoutes.get(
  '/:rid',
  authenticate,
  superAdmin,
  validate({ params: insightsRestaurantParamSchema, query: insightsQuerySchema }),
  asyncHandler(ctrl.dishes),
);

/** The website sends opened dishes in small batches: 30 batches a minute per address and restaurant. */
const viewsLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 30,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip ?? '')}|${typeof req.params.slug === 'string' ? req.params.slug.slice(0, 80) : ''}`,
});

/** /public/restaurants/:slug/views — no sign-in, anonymous counts. */
export const publicViewsRoutes: Router = Router({ mergeParams: true });
publicViewsRoutes.post(
  '/',
  validate({ params: z.object({ slug: z.string().trim().toLowerCase().min(1).max(100) }) }),
  viewsLimit,
  validate({ body: recordViewsSchema }),
  asyncHandler(ctrl.record),
);
