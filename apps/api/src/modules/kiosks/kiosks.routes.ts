import {
  Permission,
  createKioskSchema,
  kioskOrderSchema,
  kioskParamSchema,
  kioskRestaurantParamSchema,
  pairKioskSchema,
  publicKioskParamSchema,
  renameKioskSchema,
} from '@scanzaa/shared';
import { ipKeyGenerator } from 'express-rate-limit';
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { named } from '../../utils/named';
import { fail } from '../../utils/response';
import * as ctrl from './kiosks.controller';
import { authDevice } from './kiosks.service';

// Rule 14 order: authenticate → restaurant role → permission, then validate the body.
const restaurant = [validate({ params: kioskRestaurantParamSchema }), requireRestaurantRole()];
const one = [validate({ params: kioskParamSchema }), requireRestaurantRole()];
const manage = requirePermission(Permission.KIOSK_MANAGE);

/** /restaurants/:rid/kiosks (Owner, Manager) */
export const kiosksRoutes: Router = Router({ mergeParams: true });
kiosksRoutes.use(authenticate);
kiosksRoutes.get('/', ...restaurant, manage, asyncHandler(ctrl.list));
kiosksRoutes.post(
  '/',
  ...restaurant,
  manage,
  validate({ body: createKioskSchema }),
  asyncHandler(ctrl.create),
);
kiosksRoutes.patch(
  '/:id',
  ...one,
  manage,
  validate({ body: renameKioskSchema }),
  asyncHandler(ctrl.rename),
);
kiosksRoutes.post('/:id/pairing-code', ...one, manage, asyncHandler(ctrl.pairingCode));
kiosksRoutes.post('/:id/disconnect', ...one, manage, asyncHandler(ctrl.disconnect));
kiosksRoutes.delete('/:id', ...one, manage, asyncHandler(ctrl.remove));

// ---------- the device ----------

const ipAndSlug = (req: Request) =>
  `${ipKeyGenerator(req.ip ?? '')}|${typeof req.params.slug === 'string' ? req.params.slug.slice(0, 80) : ''}`;

/** Guessing a 6-digit code: 8 tries per 10 minutes per address, and 40 per restaurant whatever the address. */
const pairIpLimit = createRateLimiter({
  windowMs: 10 * 60_000,
  limit: 8,
  skipSuccessfulRequests: true, // only wrong guesses count
  keyGenerator: ipAndSlug,
  handler: (_req, res) =>
    fail(res, 429, 'RATE_LIMITED', 'Too many tries. Please wait a few minutes.'),
});
const pairSlugLimit = createRateLimiter({
  windowMs: 10 * 60_000,
  limit: 40,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `pair|${typeof req.params.slug === 'string' ? req.params.slug.slice(0, 80) : ''}`,
  handler: (_req, res) =>
    fail(res, 429, 'RATE_LIMITED', 'Too many tries. Please wait a few minutes.'),
});
/** Per device (its cookie), not per address: many kiosks can share one restaurant Wi-Fi address. */
const deviceKey = (req: Request) => ctrl.readKioskCookie(req)?.slice(0, 64) ?? ipAndSlug(req);
const sessionLimit = createRateLimiter({ windowMs: 60_000, limit: 30, keyGenerator: deviceKey });
const orderLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: deviceKey,
  handler: (_req, res) =>
    fail(res, 429, 'RATE_LIMITED', 'Too many orders from this screen. Please wait a moment.'),
});

/** Checks the cookie against this restaurant and puts the device on the request. */
const kioskDevice = named(
  'kioskDevice',
  asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    req.kiosk = await authDevice(req.params.slug as string, ctrl.readKioskCookie(req));
    next();
  }),
);

/** /public/kiosk/:slug — no sign-in; the paired device's cookie is the credential. */
export const publicKioskRoutes: Router = Router({ mergeParams: true });
publicKioskRoutes.post(
  '/pair',
  validate({ params: publicKioskParamSchema }),
  pairSlugLimit,
  pairIpLimit,
  validate({ body: pairKioskSchema }),
  asyncHandler(ctrl.pair),
);
publicKioskRoutes.get(
  '/session',
  validate({ params: publicKioskParamSchema }),
  sessionLimit,
  kioskDevice,
  asyncHandler(ctrl.session),
);
publicKioskRoutes.post(
  '/orders',
  validate({ params: publicKioskParamSchema }),
  orderLimit,
  kioskDevice,
  validate({ body: kioskOrderSchema }),
  asyncHandler(ctrl.placeOrder),
);
publicKioskRoutes.post(
  '/forget',
  validate({ params: publicKioskParamSchema }),
  sessionLimit,
  asyncHandler(ctrl.forget),
);
