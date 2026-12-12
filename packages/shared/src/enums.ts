/**
 * Domain enums shared by api and web.
 * Values mirror the Prisma enums in apps/api/prisma/schema.prisma (SCANZAA.md Part 6) — keep in sync.
 */

export const PlatformRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  SALES_EXECUTIVE: 'SALES_EXECUTIVE',
} as const;
export type PlatformRole = (typeof PlatformRole)[keyof typeof PlatformRole];

export const RestaurantRole = {
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  WAITER: 'WAITER',
  CHEF: 'CHEF',
} as const;
export type RestaurantRole = (typeof RestaurantRole)[keyof typeof RestaurantRole];

/** Any role a user can hold, platform-level or restaurant-level. */
export type Role = PlatformRole | RestaurantRole;

export const OrderingMode = {
  CUSTOMER_ONLY: 'CUSTOMER_ONLY',
  WAITER_ONLY: 'WAITER_ONLY',
  BOTH: 'BOTH',
} as const;
export type OrderingMode = (typeof OrderingMode)[keyof typeof OrderingMode];

export const RestaurantStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
} as const;
export type RestaurantStatus = (typeof RestaurantStatus)[keyof typeof RestaurantStatus];

export const OrderStatus = {
  PLACED: 'PLACED',
  ACCEPTED: 'ACCEPTED',
  PREPARING: 'PREPARING',
  READY: 'READY',
  SERVED: 'SERVED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const OrderItemStatus = {
  PENDING: 'PENDING',
  PREPARING: 'PREPARING',
  READY: 'READY',
} as const;
export type OrderItemStatus = (typeof OrderItemStatus)[keyof typeof OrderItemStatus];

export const OrderSource = {
  CUSTOMER_QR: 'CUSTOMER_QR',
  WAITER: 'WAITER',
} as const;
export type OrderSource = (typeof OrderSource)[keyof typeof OrderSource];

export const LeadStatus = {
  NEW: 'NEW',
  CONTACTED: 'CONTACTED',
  DEMO: 'DEMO',
  WON: 'WON',
  LOST: 'LOST',
} as const;
export type LeadStatus = (typeof LeadStatus)[keyof typeof LeadStatus];
