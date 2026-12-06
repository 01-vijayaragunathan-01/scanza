import { Router } from 'express';
import { activityRoutes } from './modules/activity/activity.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { healthRoutes } from './modules/health/health.routes';
import { leadsRoutes } from './modules/leads/leads.routes';
import { categoriesRoutes, dishesRoutes, publicMenuRoutes } from './modules/menu/menu.routes';
import {
  publicRestaurantsRoutes,
  restaurantsRoutes,
} from './modules/restaurants/restaurants.routes';
import { staffRoutes } from './modules/staff/staff.routes';
import { publicTablesRoutes, tablesRoutes } from './modules/tables/tables.routes';
import { uploadsRoutes } from './modules/uploads/uploads.routes';
import { usersRoutes } from './modules/users/users.routes';

/**
 * Mounted at /api/v1. Each feature module exports a router from
 * modules/<name>/<name>.routes.ts and is mounted here.
 */
export const apiRouter: Router = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/platform/users', usersRoutes);
apiRouter.use('/platform/activity', activityRoutes);
apiRouter.use('/leads', leadsRoutes);
// Restaurant sub-resources first, so they don't fall through restaurantsRoutes.
apiRouter.use('/restaurants/:rid/staff', staffRoutes);
apiRouter.use('/restaurants/:rid/categories', categoriesRoutes);
apiRouter.use('/restaurants/:rid/dishes', dishesRoutes);
apiRouter.use('/restaurants/:rid/tables', tablesRoutes);
apiRouter.use('/restaurants', restaurantsRoutes);
apiRouter.use('/public/restaurants/:slug/menu', publicMenuRoutes);
apiRouter.use('/public/restaurants', publicRestaurantsRoutes);
apiRouter.use('/public/tables', publicTablesRoutes);
apiRouter.use('/uploads', uploadsRoutes);
