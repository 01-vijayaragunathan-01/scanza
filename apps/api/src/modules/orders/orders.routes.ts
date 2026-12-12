import { Permission } from '@scanzaa/shared';
import { Router, type Request } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { fail } from '../../utils/response';
import * as ctrl from './orders.controller';
import {
  assignWaiterSchema,
  createPublicOrderSchema,
  createStaffOrderSchema,
  listOrdersQuerySchema,
  orderItemParamSchema,
  orderParamSchema,
  publicSessionParamSchema,
  publicSessionQuerySchema,
  qrTokenParamSchema,
  tableItemParamSchema,
  updateOrderItemStatusSchema,
  updateOrderStatusSchema,
} from './orders.schema';

// Rule 14 order: authenticate → restaurant role → permission, then validate the body/query.
const restaurant = [validate({ params: orderParamSchema }), requireRestaurantRole()];
const item = [validate({ params: orderItemParamSchema }), requireRestaurantRole()];

/**
 * /restaurants/:rid/orders. Viewing: order.view (all restaurant roles + admins). Taking: order.take.
 * Status changes: checked per transition in the service (canTransitionOrder); platform admins only view.
 */
export const ordersRoutes: Router = Router({ mergeParams: true });
ordersRoutes.use(authenticate);
ordersRoutes.get(
  '/',
  ...restaurant,
  requirePermission(Permission.ORDER_VIEW),
  validate({ query: listOrdersQuerySchema }),
  asyncHandler(ctrl.list),
);
ordersRoutes.post(
  '/',
  ...restaurant,
  requirePermission(Permission.ORDER_TAKE),
  validate({ body: createStaffOrderSchema }),
  asyncHandler(ctrl.create),
);
ordersRoutes.get('/:id', ...item, requirePermission(Permission.ORDER_VIEW), asyncHandler(ctrl.get));
ordersRoutes.patch(
  '/:id/status',
  ...item,
  requirePermission(Permission.ORDER_VIEW),
  validate({ body: updateOrderStatusSchema }),
  asyncHandler(ctrl.updateStatus),
);

ordersRoutes.patch(
  '/:id/waiter',
  ...item,
  requirePermission(Permission.ORDER_REASSIGN),
  validate({ body: assignWaiterSchema }),
  asyncHandler(ctrl.assignWaiter),
);

/** /restaurants/:rid/order-items/:id/status (kitchen) */
export const orderItemsRoutes: Router = Router({ mergeParams: true });
orderItemsRoutes.patch(
  '/:id/status',
  authenticate,
  ...item,
  requirePermission(Permission.ORDER_ITEM_STATUS),
  validate({ body: updateOrderItemStatusSchema }),
  asyncHandler(ctrl.updateItemStatus),
);

/** /restaurants/:rid/tables/:id/close-session — whoever serves (OWNER, MANAGER, WAITER) settles the bill. */
export const closeSessionRoutes: Router = Router({ mergeParams: true });
closeSessionRoutes.post(
  '/',
  authenticate,
  validate({ params: tableItemParamSchema }),
  requireRestaurantRole(),
  requirePermission(Permission.ORDER_MARK_SERVED),
  asyncHandler(ctrl.closeSession),
);

// ---------- public ----------

const tokenKey = (prefix: string) => (req: Request) =>
  `${prefix}:${String(req.params.qrToken ?? '')}`;

/** Public orders: 10/min per IP and 10/min per table QR (SCANZAA.md Part 7). */
const orderIpLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: (req) => `order-ip:${ipKeyGenerator(req.ip ?? '')}`,
});
const orderTokenLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: tokenKey('order-qr'),
});
/** Call waiter: once a minute per table. */
const callWaiterLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 1,
  keyGenerator: tokenKey('call'),
  handler: (_req, res) => {
    fail(
      res,
      429,
      'RATE_LIMITED',
      'The waiter has already been called. They will be with you shortly.',
    );
  },
});
const trackingLimit = createRateLimiter({ windowMs: 60_000, limit: 60 });

/** /public/tables/:qrToken/orders and /call-waiter */
export const publicTableOrdersRoutes: Router = Router({ mergeParams: true });
publicTableOrdersRoutes.post(
  '/orders',
  validate({ params: qrTokenParamSchema }),
  orderIpLimit,
  orderTokenLimit,
  validate({ body: createPublicOrderSchema }),
  asyncHandler(ctrl.placePublic),
);
publicTableOrdersRoutes.post(
  '/call-waiter',
  validate({ params: qrTokenParamSchema }),
  callWaiterLimit,
  asyncHandler(ctrl.callWaiter),
);

/** /public/sessions/:id/orders?qrToken= */
export const publicSessionsRoutes: Router = Router();
publicSessionsRoutes.get(
  '/:id/orders',
  trackingLimit,
  validate({ params: publicSessionParamSchema, query: publicSessionQuerySchema }),
  asyncHandler(ctrl.sessionOrders),
);
