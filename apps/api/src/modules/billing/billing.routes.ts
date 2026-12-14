import { Permission } from '@scanzaa/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import {
  requirePermission,
  requirePlatformRole,
  requireRestaurantRole,
} from '../../middlewares/guards';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './billing.controller';
import {
  billingParamSchema,
  updateBillingSettingsSchema,
  verifyComplianceSchema,
} from './billing.schema';

const restaurant = [validate({ params: billingParamSchema }), requireRestaurantRole()];

/** /restaurants/:rid/billing — billing settings & compliance (SCANZAA.md Prompt 23). */
export const billingRoutes: Router = Router({ mergeParams: true });
billingRoutes.use(authenticate);
// Read: whoever bills (Owner, Manager, Cashier) or configures (Owner, platform admins).
billingRoutes.get(
  '/',
  ...restaurant,
  requirePermission(Permission.BILLING_MANAGE, Permission.BILLING_SETTINGS),
  asyncHandler(ctrl.get),
);
billingRoutes.patch(
  '/',
  ...restaurant,
  requirePermission(Permission.BILLING_SETTINGS),
  validate({ body: updateBillingSettingsSchema }),
  asyncHandler(ctrl.update),
);
// Verify / reject the GSTIN and FSSAI number: the Scanzaa team only.
billingRoutes.post(
  '/verify',
  ...restaurant,
  requirePlatformRole('SUPER_ADMIN', 'ADMIN'),
  validate({ body: verifyComplianceSchema }),
  asyncHandler(ctrl.verify),
);
