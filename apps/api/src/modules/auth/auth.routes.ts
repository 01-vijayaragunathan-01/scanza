import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { loginRateLimit } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './auth.controller';
import { changePasswordSchema, loginSchema } from './auth.schema';

export const authRoutes: Router = Router();

authRoutes.post(
  '/login',
  loginRateLimit,
  validate({ body: loginSchema }),
  asyncHandler(ctrl.login),
);
authRoutes.post('/refresh', asyncHandler(ctrl.refresh));
authRoutes.post('/logout', asyncHandler(ctrl.logout));
authRoutes.get('/me', authenticate, asyncHandler(ctrl.me));
authRoutes.post(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  asyncHandler(ctrl.changePassword),
);
