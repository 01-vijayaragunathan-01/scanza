import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './users.controller';
import {
  createPlatformUserSchema,
  idParamSchema,
  listPlatformUsersQuerySchema,
  updatePlatformUserSchema,
} from './users.schema';

/** /platform/users — Super Admin only (permission platformUsers.manage). */
export const usersRoutes: Router = Router();

usersRoutes.use(authenticate, requirePermission(Permission.PLATFORM_USERS_MANAGE));

usersRoutes.get('/', validate({ query: listPlatformUsersQuerySchema }), asyncHandler(ctrl.list));
usersRoutes.post('/', validate({ body: createPlatformUserSchema }), asyncHandler(ctrl.create));
usersRoutes.get('/:id', validate({ params: idParamSchema }), asyncHandler(ctrl.get));
usersRoutes.patch(
  '/:id',
  validate({ params: idParamSchema, body: updatePlatformUserSchema }),
  asyncHandler(ctrl.update),
);
usersRoutes.post(
  '/:id/reset-password',
  validate({ params: idParamSchema }),
  asyncHandler(ctrl.resetPassword),
);
usersRoutes.delete('/:id', validate({ params: idParamSchema }), asyncHandler(ctrl.remove));
