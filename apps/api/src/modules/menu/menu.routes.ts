import { publicReadLimit } from '../../middlewares/rateLimit';
import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { slugParamSchema } from '../restaurants/restaurants.schema';
import * as ctrl from './menu.controller';
import {
  createCategorySchema,
  createDishSchema,
  dishAvailabilitySchema,
  listDishesQuerySchema,
  menuItemParamSchema,
  menuParamSchema,
  reorderCategoriesSchema,
  reorderDishesSchema,
  updateCategorySchema,
  updateDishSchema,
} from './menu.schema';

// Rule 14 order: authenticate → restaurant role → permission, then validate the body/query.
// Reading the menu: any active member (waiters and chefs need it). CRUD: menu.manage. Sold-out: dish.availability.
const restaurant = [validate({ params: menuParamSchema }), requireRestaurantRole()];
const item = [validate({ params: menuItemParamSchema }), requireRestaurantRole()];
const manage = requirePermission(Permission.MENU_MANAGE);

/** /restaurants/:rid/categories */
export const categoriesRoutes: Router = Router({ mergeParams: true });
categoriesRoutes.use(authenticate);
categoriesRoutes.get('/', ...restaurant, asyncHandler(ctrl.listCategories));
categoriesRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createCategorySchema }),
  asyncHandler(ctrl.createCategory),
);
categoriesRoutes.patch(
  '/reorder',
  ...restaurant,
  manage,
  validate({ body: reorderCategoriesSchema }),
  asyncHandler(ctrl.reorderCategories),
);
categoriesRoutes.patch(
  '/:id',
  ...item,
  manage,
  validate({ body: updateCategorySchema }),
  asyncHandler(ctrl.updateCategory),
);
categoriesRoutes.delete('/:id', ...item, manage, asyncHandler(ctrl.deleteCategory));

/** /restaurants/:rid/dishes */
export const dishesRoutes: Router = Router({ mergeParams: true });
dishesRoutes.use(authenticate);
dishesRoutes.get(
  '/',
  ...restaurant,
  validate({ query: listDishesQuerySchema }),
  asyncHandler(ctrl.listDishes),
);
dishesRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createDishSchema }),
  asyncHandler(ctrl.createDish),
);
dishesRoutes.patch(
  '/reorder',
  ...restaurant,
  manage,
  validate({ body: reorderDishesSchema }),
  asyncHandler(ctrl.reorderDishes),
);
dishesRoutes.patch(
  '/:id/availability',
  ...item,
  requirePermission(Permission.DISH_AVAILABILITY),
  validate({ body: dishAvailabilitySchema }),
  asyncHandler(ctrl.setAvailability),
);
dishesRoutes.patch(
  '/:id',
  ...item,
  manage,
  validate({ body: updateDishSchema }),
  asyncHandler(ctrl.updateDish),
);
dishesRoutes.delete('/:id', ...item, manage, asyncHandler(ctrl.deleteDish));

/** /public/restaurants/:slug/menu (no auth) */
export const publicMenuRoutes: Router = Router({ mergeParams: true });
publicMenuRoutes.get(
  '/',
  publicReadLimit,
  validate({ params: slugParamSchema }),
  asyncHandler(ctrl.publicMenu),
);
