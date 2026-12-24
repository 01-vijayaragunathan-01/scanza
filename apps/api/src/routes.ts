import { billingRoutes } from './modules/billing/billing.routes';
import { billsRoutes } from './modules/bills/bills.routes';
import { Router } from 'express';
import { activityRoutes } from './modules/activity/activity.routes';
import { analyticsRoutes } from './modules/analytics/analytics.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { healthRoutes } from './modules/health/health.routes';
import { kiosksRoutes, publicKioskRoutes } from './modules/kiosks/kiosks.routes';
import { feedbackRoutes, publicFeedbackRoutes } from './modules/feedback/feedback.routes';
import { insightsRoutes, publicViewsRoutes } from './modules/insights/insights.routes';
import { offersRoutes } from './modules/offers/offers.routes';
import { leadsRoutes, publicLeadsRoutes, requestsRoutes } from './modules/leads/leads.routes';
import { categoriesRoutes, dishesRoutes, publicMenuRoutes } from './modules/menu/menu.routes';
import { overviewRoutes } from './modules/overview/overview.routes';
import {
  closeSessionRoutes,
  orderItemsRoutes,
  ordersRoutes,
  publicSessionsRoutes,
  publicTableOrdersRoutes,
} from './modules/orders/orders.routes';
import {
  publicRestaurantsRoutes,
  restaurantsRoutes,
} from './modules/restaurants/restaurants.routes';
import { staffRoutes } from './modules/staff/staff.routes';
import { publicTablesRoutes, tablesRoutes } from './modules/tables/tables.routes';
import { uploadsRoutes } from './modules/uploads/uploads.routes';
import { usersRoutes } from './modules/users/users.routes';

/**
 * Every router and where it is mounted under /api/v1 (one table, so test/routes.test.ts can check each route's
 * middleware chain). Order matters: restaurant sub-resources come before restaurantsRoutes so they don't fall
 * through it. Public mounts (no sign-in) start with /public, /auth or /health.
 */
export const MOUNTS: readonly (readonly [path: string, router: Router])[] = [
  ['/health', healthRoutes],
  ['/auth', authRoutes],
  ['/platform/users', usersRoutes],
  ['/platform/activity', activityRoutes],
  ['/platform/overview', overviewRoutes],
  ['/platform/insights', insightsRoutes],
  ['/platform/requests', requestsRoutes],
  ['/leads', leadsRoutes],
  ['/restaurants/:rid/staff', staffRoutes],
  ['/restaurants/:rid/categories', categoriesRoutes],
  ['/restaurants/:rid/dishes', dishesRoutes],
  ['/restaurants/:rid/tables/:id/close-session', closeSessionRoutes],
  ['/restaurants/:rid/tables', tablesRoutes],
  ['/restaurants/:rid/orders', ordersRoutes],
  ['/restaurants/:rid/order-items', orderItemsRoutes],
  ['/restaurants/:rid/analytics', analyticsRoutes],
  ['/restaurants/:rid/billing', billingRoutes],
  ['/restaurants/:rid/bills', billsRoutes],
  ['/restaurants/:rid/kiosks', kiosksRoutes],
  ['/restaurants/:rid/offers', offersRoutes],
  ['/restaurants/:rid/feedback', feedbackRoutes],
  ['/restaurants', restaurantsRoutes],
  ['/public/restaurants/:slug/menu', publicMenuRoutes],
  ['/public/restaurants/:slug/feedback', publicFeedbackRoutes],
  ['/public/restaurants/:slug/views', publicViewsRoutes],
  ['/public/restaurants', publicRestaurantsRoutes],
  ['/public/tables/:qrToken', publicTableOrdersRoutes],
  ['/public/tables', publicTablesRoutes],
  ['/public/sessions', publicSessionsRoutes],
  ['/public/kiosk/:slug', publicKioskRoutes],
  ['/public/leads', publicLeadsRoutes],
  ['/uploads', uploadsRoutes],
];

export const apiRouter: Router = Router();
for (const [path, router] of MOUNTS) apiRouter.use(path, router);
