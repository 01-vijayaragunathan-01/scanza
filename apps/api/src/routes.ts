import { Router } from 'express';
import { activityRoutes } from './modules/activity/activity.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { healthRoutes } from './modules/health/health.routes';
import { leadsRoutes } from './modules/leads/leads.routes';
import {
  publicRestaurantsRoutes,
  restaurantsRoutes,
} from './modules/restaurants/restaurants.routes';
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
apiRouter.use('/restaurants', restaurantsRoutes);
apiRouter.use('/public/restaurants', publicRestaurantsRoutes);
