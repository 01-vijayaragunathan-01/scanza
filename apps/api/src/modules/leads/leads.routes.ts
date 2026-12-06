import { Permission } from '@renza/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './leads.controller';
import {
  createLeadSchema,
  idParamSchema,
  listLeadsQuerySchema,
  updateLeadSchema,
} from './leads.schema';

/** /leads — SUPER_ADMIN, ADMIN (all leads), SALES_EXECUTIVE (own leads). */
export const leadsRoutes: Router = Router();

leadsRoutes.use(authenticate, requirePermission(Permission.LEADS_MANAGE));

leadsRoutes.get('/', validate({ query: listLeadsQuerySchema }), asyncHandler(ctrl.list));
leadsRoutes.get('/assignees', asyncHandler(ctrl.assignees));
leadsRoutes.post('/', validate({ body: createLeadSchema }), asyncHandler(ctrl.create));
leadsRoutes.get('/:id', validate({ params: idParamSchema }), asyncHandler(ctrl.get));
leadsRoutes.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateLeadSchema }),
  asyncHandler(ctrl.update),
);
// Converting starts website creation, so it needs the restaurant-create permission (admins only).
leadsRoutes.post(
  '/:id/convert',
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  validate({ params: idParamSchema }),
  asyncHandler(ctrl.convert),
);
