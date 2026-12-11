import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePlatformRole } from '../../middlewares/guards';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './overview.controller';

/** /platform/overview — dashboard counts for the platform team (sales execs: their own scope). */
export const overviewRoutes: Router = Router();

overviewRoutes.get(
  '/',
  authenticate,
  requirePlatformRole('SUPER_ADMIN', 'ADMIN', 'SALES_EXECUTIVE'),
  asyncHandler(ctrl.get),
);
