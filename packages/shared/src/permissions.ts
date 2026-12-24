/**
 * Permission matrix — SCANZAA.md Part 5. Single source of truth for backend guards
 * (requirePermission) and frontend UI (usePermission / hiding buttons).
 */
import type { PlatformRole, RestaurantRole, Role } from './enums';

export const Permission = {
  /** CRUD Admins / Sales Execs */
  PLATFORM_USERS_MANAGE: 'platformUsers.manage',
  /** View admin activity log (ADMIN: own actions only) */
  ACTIVITY_VIEW: 'activity.view',
  /** Manage leads (SALES_EXECUTIVE: own leads only) */
  LEADS_MANAGE: 'leads.manage',
  /** Create / delete restaurant website */
  RESTAURANT_CREATE_DELETE: 'restaurant.createDelete',
  /** Edit theme / ordering mode */
  RESTAURANT_THEME_EDIT: 'restaurant.themeEdit',
  /** Suspend restaurant */
  RESTAURANT_SUSPEND: 'restaurant.suspend',
  /** CRUD Owner / Manager */
  STAFF_MANAGERS_MANAGE: 'staff.managersManage',
  /** CRUD Waiters / Chefs */
  STAFF_CREW_MANAGE: 'staff.crewManage',
  /** CRUD menu categories & dishes */
  MENU_MANAGE: 'menu.manage',
  /** Toggle dish availability (sold out) */
  DISH_AVAILABILITY: 'dish.availability',
  /** CRUD tables / regenerate QR */
  TABLES_MANAGE: 'tables.manage',
  /** Take order for a table (only if the restaurant's waiterOrdering is on — checked in the service) */
  ORDER_TAKE: 'order.take',
  /** View live orders (CHEF: kitchen view) */
  ORDER_VIEW: 'order.view',
  /** Update item status (preparing/ready) */
  ORDER_ITEM_STATUS: 'orderItem.status',
  /** Mark served */
  ORDER_MARK_SERVED: 'order.markServed',
  /** Cancel order */
  ORDER_CANCEL: 'order.cancel',
  /** Reassign an active order to another waiter (live order board, Prompt 19) */
  ORDER_REASSIGN: 'order.reassign',
  /** Waiter performance reports (WAITER: own stats only) */
  REPORTS_WAITER: 'reports.waiter',
  /** Create, print and settle bills (Phase E, Prompt 24) */
  BILLING_MANAGE: 'billing.manage',
  /** Discounts, custom bill items, voiding bills */
  BILLING_ADJUST: 'billing.adjust',
  /** Billing settings: GSTIN, FSSAI, bill layout (Prompt 23) */
  BILLING_SETTINGS: 'billing.settings',
  /** Pair and manage kiosk devices (Prompt 26) */
  KIOSK_MANAGE: 'kiosk.manage',
  /** Offers: price cuts, buy X get Y, bill discounts (Prompt 31) */
  OFFERS_MANAGE: 'offers.manage',
  /** Read guest feedback (Prompt 32) */
  FEEDBACK_VIEW: 'feedback.view',
  /** Dish views and order counts across restaurants (Prompt 33): Super Admin only */
  INSIGHTS_VIEW: 'insights.view',
} as const;
export type Permission = (typeof Permission)[keyof typeof Permission];

const SA = 'SUPER_ADMIN';
const AD = 'ADMIN';
const SE = 'SALES_EXECUTIVE';
const OW = 'OWNER';
const MG = 'MANAGER';
const WT = 'WAITER';
const CH = 'CHEF';
const CA = 'CASHIER';

/**
 * The Super Admin has every permission (Prompt 29). Inside restaurants the Admin can do everything an Owner can too
 * (2026-12-24, user's decision). `test/permissions.test.ts` keeps both true.
 */
export const PERMISSIONS: Record<Permission, readonly Role[]> = {
  [Permission.PLATFORM_USERS_MANAGE]: [SA],
  [Permission.ACTIVITY_VIEW]: [SA, AD],
  [Permission.LEADS_MANAGE]: [SA, AD, SE],
  [Permission.RESTAURANT_CREATE_DELETE]: [SA, AD],
  [Permission.RESTAURANT_THEME_EDIT]: [SA, AD, OW],
  [Permission.RESTAURANT_SUSPEND]: [SA, AD],
  [Permission.STAFF_MANAGERS_MANAGE]: [SA, AD, OW],
  [Permission.STAFF_CREW_MANAGE]: [SA, AD, OW, MG],
  [Permission.MENU_MANAGE]: [SA, AD, OW, MG],
  [Permission.DISH_AVAILABILITY]: [SA, AD, OW, MG, CH],
  [Permission.TABLES_MANAGE]: [SA, AD, OW, MG],
  [Permission.ORDER_TAKE]: [SA, AD, OW, MG, WT],
  [Permission.ORDER_VIEW]: [SA, AD, OW, MG, WT, CH, CA],
  [Permission.ORDER_ITEM_STATUS]: [SA, AD, OW, MG, CH],
  [Permission.ORDER_MARK_SERVED]: [SA, AD, OW, MG, WT],
  [Permission.ORDER_CANCEL]: [SA, AD, OW, MG],
  [Permission.ORDER_REASSIGN]: [SA, AD, OW, MG],
  [Permission.REPORTS_WAITER]: [SA, AD, OW, MG, WT],
  [Permission.BILLING_MANAGE]: [SA, AD, OW, MG, CA],
  [Permission.BILLING_ADJUST]: [SA, AD, OW, MG],
  [Permission.BILLING_SETTINGS]: [SA, AD, OW],
  [Permission.KIOSK_MANAGE]: [SA, AD, OW, MG],
  [Permission.OFFERS_MANAGE]: [SA, AD, OW, MG],
  [Permission.FEEDBACK_VIEW]: [SA, AD, OW, MG],
  [Permission.INSIGHTS_VIEW]: [SA],
};

/**
 * Cells marked "own" in Part 5: the role has the permission but only over its own records.
 * Services must apply the extra filter (e.g. activity.actorId = me) when isOwnScoped() is true.
 */
export const OWN_SCOPED: Partial<Record<Permission, readonly Role[]>> = {
  [Permission.ACTIVITY_VIEW]: [AD],
  [Permission.LEADS_MANAGE]: [SE],
  [Permission.REPORTS_WAITER]: [WT],
};

/**
 * Rules that look at the restaurant role (who may move an order, Prompt 10) treat the Super Admin and the Admin
 * (2026-12-24) as an Owner of
 * every restaurant (Prompt 29). Admins and others keep their own role.
 */
export function actingRestaurantRole(
  platformRole: PlatformRole | null | undefined,
  restaurantRole: RestaurantRole | null | undefined,
): RestaurantRole | null {
  return (
    restaurantRole ?? (platformRole === 'SUPER_ADMIN' || platformRole === 'ADMIN' ? 'OWNER' : null)
  );
}

/** Does this single role have the permission? */
export function can(role: Role | null | undefined, permission: Permission): boolean {
  return role ? PERMISSIONS[permission].includes(role) : false;
}

/** Does any of the user's roles (platform role and/or restaurant role) have the permission? */
export function canAny(
  roles: readonly (Role | null | undefined)[],
  permission: Permission,
): boolean {
  return roles.some((r) => can(r, permission));
}

/** True when the role's access to this permission is limited to its own records. */
export function isOwnScoped(role: Role | null | undefined, permission: Permission): boolean {
  return role ? (OWN_SCOPED[permission]?.includes(role) ?? false) : false;
}

// ---------- staff management (SCANZAA.md Prompt 7) ----------

const RESTAURANT_ROLES: readonly RestaurantRole[] = [
  'OWNER',
  'MANAGER',
  'WAITER',
  'CHEF',
  'CASHIER',
];
const isPlatformAdminRole = (r: PlatformRole | null | undefined) =>
  r === 'SUPER_ADMIN' || r === 'ADMIN';

/**
 * Can this actor create / edit / deactivate a member whose role is `targetRole`?
 * OWNER/MANAGER members need staff.managersManage; WAITER/CHEF/CASHIER need staff.crewManage.
 * (So a MANAGER can't touch owners or other managers — "nobody below OWNER can edit an OWNER".)
 */
export function canManageStaffRole(
  platformRole: PlatformRole | null | undefined,
  restaurantRole: RestaurantRole | null | undefined,
  targetRole: RestaurantRole,
): boolean {
  const permission =
    targetRole === 'OWNER' || targetRole === 'MANAGER'
      ? Permission.STAFF_MANAGERS_MANAGE
      : Permission.STAFF_CREW_MANAGE;
  return canAny([platformRole, restaurantRole], permission);
}

/**
 * Roles this actor may give someone (create or role change). Only the Scanzaa team can make an OWNER;
 * an OWNER can add MANAGER/WAITER/CHEF/CASHIER, a MANAGER only WAITER/CHEF/CASHIER.
 */
export function assignableRestaurantRoles(
  platformRole: PlatformRole | null | undefined,
  restaurantRole: RestaurantRole | null | undefined,
): RestaurantRole[] {
  return RESTAURANT_ROLES.filter(
    (r) =>
      canManageStaffRole(platformRole, restaurantRole, r) &&
      (r !== 'OWNER' || isPlatformAdminRole(platformRole)),
  );
}
