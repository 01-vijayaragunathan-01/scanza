import { createFeedbackSchema, listFeedbackQuerySchema, Permission } from '@scanzaa/shared';
import { ipKeyGenerator } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { fail } from '../../utils/response';
import * as ctrl from './feedback.controller';

/** /restaurants/:rid/feedback — Owner, Manager, platform admins (SCANZAA.md Prompt 32). */
export const feedbackRoutes: Router = Router({ mergeParams: true });
feedbackRoutes.get(
  '/',
  authenticate,
  validate({ params: z.object({ rid: z.string().trim().min(1).max(64) }) }),
  requireRestaurantRole(),
  requirePermission(Permission.FEEDBACK_VIEW),
  validate({ query: listFeedbackQuerySchema }),
  asyncHandler(ctrl.list),
);

/** A guest leaves one, maybe two: 3 per 10 minutes per address and restaurant stops floods. */
const feedbackLimit = createRateLimiter({
  windowMs: 10 * 60_000,
  limit: 3,
  // Only feedback that was kept counts: a guest whose form was refused can fix it and send again.
  skipFailedRequests: true,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip ?? '')}|${typeof req.params.slug === 'string' ? req.params.slug.slice(0, 80) : ''}`,
  handler: (_req, res) =>
    fail(
      res,
      429,
      'RATE_LIMITED',
      'Thanks! We already have your feedback. Please try again later.',
    ),
});

/** /public/restaurants/:slug/feedback — no sign-in. */
export const publicFeedbackRoutes: Router = Router({ mergeParams: true });
publicFeedbackRoutes.post(
  '/',
  validate({ params: z.object({ slug: z.string().trim().toLowerCase().min(1).max(100) }) }),
  feedbackLimit,
  validate({ body: createFeedbackSchema }),
  asyncHandler(ctrl.submit),
);
