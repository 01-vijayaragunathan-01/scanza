import {
  createOfferSchema,
  offerParamSchema,
  Permission,
  updateOfferSchema,
} from '@scanzaa/shared';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './offers.controller';

// Rule 14 order: authenticate → restaurant role → permission, then validate the body.
const restaurant = [
  validate({ params: z.object({ rid: z.string().trim().min(1).max(64) }) }),
  requireRestaurantRole(),
];
const one = [validate({ params: offerParamSchema }), requireRestaurantRole()];
const manage = requirePermission(Permission.OFFERS_MANAGE);

/** /restaurants/:rid/offers (Owner, Manager, platform admins) — SCANZAA.md Prompt 31 */
export const offersRoutes: Router = Router({ mergeParams: true });
offersRoutes.use(authenticate);
offersRoutes.get('/', ...restaurant, manage, asyncHandler(ctrl.list));
offersRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createOfferSchema }),
  asyncHandler(ctrl.create),
);
offersRoutes.patch(
  '/:id',
  ...one,
  manage,
  validate({ body: updateOfferSchema }),
  asyncHandler(ctrl.update),
);
offersRoutes.delete('/:id', ...one, manage, asyncHandler(ctrl.remove));
