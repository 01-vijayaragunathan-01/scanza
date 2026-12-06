import { Permission } from '@renza/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import {
  requirePermission,
  requirePlatformRole,
  requireRestaurantRole,
} from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './restaurants.controller';
import {
  checkSlugQuerySchema,
  createRestaurantSchema,
  deleteRestaurantQuerySchema,
  listRestaurantsQuerySchema,
  restaurantParamSchema,
  slugParamSchema,
  tenantThemeSchema,
  updateRestaurantSchema,
  updateRestaurantStatusSchema,
} from './restaurants.schema';

/** /restaurants — the websites. */
export const restaurantsRoutes: Router = Router();

restaurantsRoutes.use(authenticate);

// Platform team: admins see all, sales execs see restaurants from their own leads.
restaurantsRoutes.get(
  '/',
  requirePlatformRole('SUPER_ADMIN', 'ADMIN', 'SALES_EXECUTIVE'),
  validate({ query: listRestaurantsQuerySchema }),
  asyncHandler(ctrl.list),
);
restaurantsRoutes.get(
  '/check-slug',
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  validate({ query: checkSlugQuerySchema }),
  asyncHandler(ctrl.checkSlug),
);
restaurantsRoutes.post(
  '/',
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  validate({ body: createRestaurantSchema }),
  asyncHandler(ctrl.create),
);

// One restaurant: any active member can read; owner + platform admins can edit.
restaurantsRoutes.get(
  '/:rid',
  validate({ params: restaurantParamSchema }),
  requireRestaurantRole(),
  asyncHandler(ctrl.get),
);
restaurantsRoutes.patch(
  '/:rid',
  validate({ params: restaurantParamSchema, body: updateRestaurantSchema }),
  requireRestaurantRole(),
  requirePermission(Permission.RESTAURANT_THEME_EDIT),
  asyncHandler(ctrl.update),
);
restaurantsRoutes.patch(
  '/:rid/theme',
  validate({ params: restaurantParamSchema, body: tenantThemeSchema }),
  requireRestaurantRole(),
  requirePermission(Permission.RESTAURANT_THEME_EDIT),
  asyncHandler(ctrl.updateTheme),
);
restaurantsRoutes.patch(
  '/:rid/status',
  validate({ params: restaurantParamSchema, body: updateRestaurantStatusSchema }),
  requirePermission(Permission.RESTAURANT_SUSPEND),
  asyncHandler(ctrl.updateStatus),
);
restaurantsRoutes.delete(
  '/:rid',
  validate({ params: restaurantParamSchema, query: deleteRestaurantQuerySchema }),
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  asyncHandler(ctrl.remove),
);

/** /public/restaurants — no auth. */
export const publicRestaurantsRoutes: Router = Router();

publicRestaurantsRoutes.get(
  '/:slug',
  validate({ params: slugParamSchema }),
  asyncHandler(ctrl.getPublic),
);
