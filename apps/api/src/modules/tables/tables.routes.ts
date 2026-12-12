import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './tables.controller';
import {
  bulkCreateTablesSchema,
  createTableSchema,
  listTablesQuerySchema,
  qrSheetQuerySchema,
  qrTokenParamSchema,
  tableItemParamSchema,
  tableParamSchema,
  tableQrQuerySchema,
  updateTableSchema,
} from './tables.schema';

// Rule 14 order: authenticate → restaurant role → permission, then validate the body/query.
// Listing: any active member (the waiter app shows the table grid). Everything else: tables.manage.
const restaurant = [validate({ params: tableParamSchema }), requireRestaurantRole()];
const item = [validate({ params: tableItemParamSchema }), requireRestaurantRole()];
const manage = requirePermission(Permission.TABLES_MANAGE);

/** /restaurants/:rid/tables */
export const tablesRoutes: Router = Router({ mergeParams: true });
tablesRoutes.use(authenticate);
tablesRoutes.get(
  '/',
  ...restaurant,
  validate({ query: listTablesQuerySchema }),
  asyncHandler(ctrl.list),
);
tablesRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createTableSchema }),
  asyncHandler(ctrl.create),
);
tablesRoutes.post(
  '/bulk',
  ...restaurant,
  manage,
  validate({ body: bulkCreateTablesSchema }),
  asyncHandler(ctrl.bulkCreate),
);
tablesRoutes.get(
  '/qr-sheet.pdf',
  ...restaurant,
  manage,
  validate({ query: qrSheetQuerySchema }),
  asyncHandler(ctrl.qrSheet),
);
tablesRoutes.patch(
  '/:id',
  ...item,
  manage,
  validate({ body: updateTableSchema }),
  asyncHandler(ctrl.update),
);
tablesRoutes.delete('/:id', ...item, manage, asyncHandler(ctrl.remove));
tablesRoutes.post('/:id/regenerate-qr', ...item, manage, asyncHandler(ctrl.regenerateQr));
tablesRoutes.get(
  '/:id/qr.png',
  ...item,
  manage,
  validate({ query: tableQrQuerySchema }),
  asyncHandler(ctrl.qrImage('png')),
);
tablesRoutes.get(
  '/:id/qr.svg',
  ...item,
  manage,
  validate({ query: tableQrQuerySchema }),
  asyncHandler(ctrl.qrImage('svg')),
);

/** 60 scans per minute per IP: a scan may open a session (a DB write). */
const scanRateLimit = createRateLimiter({ windowMs: 60_000, limit: 60 });

/** /public/tables (no auth) */
export const publicTablesRoutes: Router = Router();
publicTablesRoutes.get(
  '/:qrToken',
  scanRateLimit,
  validate({ params: qrTokenParamSchema }),
  asyncHandler(ctrl.scan),
);
