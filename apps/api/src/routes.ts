import { Router } from 'express';
import { authRoutes } from './modules/auth/auth.routes';
import { healthRoutes } from './modules/health/health.routes';

/**
 * Mounted at /api/v1. Each feature module exports a router from
 * modules/<name>/<name>.routes.ts and is mounted here.
 */
export const apiRouter: Router = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
