import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission } from '../../middlewares/guards';
import { publicLeadLimit } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './leads.controller';
import {
  createLeadSchema,
  idParamSchema,
  listLeadsQuerySchema,
  publicLeadSchema,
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

/** /public/leads — the landing page's "Get a demo" form (no sign-in; rate-limited, honeypot + timing checks). */
export const publicLeadsRoutes: Router = Router();

publicLeadsRoutes.post(
  '/',
  publicLeadLimit,
  validate({ body: publicLeadSchema }),
  asyncHandler(ctrl.createPublic),
);
