import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './bills.controller';
import {
  addBillItemSchema,
  billItemParamSchema,
  billParamSchema,
  billsRestaurantParamSchema,
  createBillSchema,
  dayReportQuerySchema,
  listBillsQuerySchema,
  payBillSchema,
  quickBillSchema,
  setDiscountSchema,
  voidBillSchema,
} from './bills.schema';

// Rule 14 order: authenticate → restaurant role → permission, then validate the body/query.
// Billing (Owner, Manager, Cashier): see, create, print and settle bills.
// Adjusting (Owner, Manager): discounts, custom items, voids. Platform admins are not part of billing.
const restaurant = [validate({ params: billsRestaurantParamSchema }), requireRestaurantRole()];
const bill = [validate({ params: billParamSchema }), requireRestaurantRole()];
const billItem = [validate({ params: billItemParamSchema }), requireRestaurantRole()];
const manage = requirePermission(Permission.BILLING_MANAGE);
const adjust = requirePermission(Permission.BILLING_ADJUST);

/** /restaurants/:rid/bills (SCANZAA.md Prompt 24) */
export const billsRoutes: Router = Router({ mergeParams: true });
billsRoutes.use(authenticate);
billsRoutes.get('/waiting', ...restaurant, manage, asyncHandler(ctrl.waiting));
billsRoutes.get('/menu', ...restaurant, manage, asyncHandler(ctrl.menu));
billsRoutes.get(
  '/report',
  ...restaurant,
  manage,
  validate({ query: dayReportQuerySchema }),
  asyncHandler(ctrl.dayReport),
);
billsRoutes.post(
  '/quick',
  ...restaurant,
  manage,
  validate({ body: quickBillSchema }),
  asyncHandler(ctrl.quick),
);
billsRoutes.get(
  '/',
  ...restaurant,
  manage,
  validate({ query: listBillsQuerySchema }),
  asyncHandler(ctrl.list),
);
billsRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createBillSchema }),
  asyncHandler(ctrl.create),
);
billsRoutes.get('/:id', ...bill, manage, asyncHandler(ctrl.get));
billsRoutes.post(
  '/:id/items',
  ...bill,
  adjust,
  validate({ body: addBillItemSchema }),
  asyncHandler(ctrl.addItem),
);
billsRoutes.delete('/:id/items/:itemId', ...billItem, adjust, asyncHandler(ctrl.removeItem));
billsRoutes.put(
  '/:id/discount',
  ...bill,
  adjust,
  validate({ body: setDiscountSchema }),
  asyncHandler(ctrl.setDiscount),
);
billsRoutes.delete('/:id/discount', ...bill, adjust, asyncHandler(ctrl.clearDiscount));
billsRoutes.post('/:id/print', ...bill, manage, asyncHandler(ctrl.print));
billsRoutes.post(
  '/:id/pay',
  ...bill,
  manage,
  validate({ body: payBillSchema }),
  asyncHandler(ctrl.pay),
);
billsRoutes.post(
  '/:id/void',
  ...bill,
  adjust,
  validate({ body: voidBillSchema }),
  asyncHandler(ctrl.voidIt),
);
