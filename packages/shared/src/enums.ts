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
  /** Bills and views live orders (Prompt 21). */
  CASHIER: 'CASHIER',
} as const;
export type RestaurantRole = (typeof RestaurantRole)[keyof typeof RestaurantRole];

/** Any role a user can hold, platform-level or restaurant-level. */
export type Role = PlatformRole | RestaurantRole;

/**
 * How a restaurant takes orders (Prompt 21): any combination of guest QR, waiters and kiosks, at least one on.
 * Replaced the single OrderingMode (CUSTOMER_ONLY / WAITER_ONLY / BOTH).
 */
export type OrderingChannels = {
  qrOrdering: boolean;
  waiterOrdering: boolean;
  kioskOrdering: boolean;
};
export const ORDERING_CHANNEL_KEYS = ['qrOrdering', 'waiterOrdering', 'kioskOrdering'] as const;
export const hasAnyOrderingChannel = (c: OrderingChannels) =>
  c.qrOrdering || c.waiterOrdering || c.kioskOrdering;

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
  /** Self-order kiosk (Prompt 26). */
  KIOSK: 'KIOSK',
  /** Quick bill at the counter (Prompt 25). */
  COUNTER: 'COUNTER',
} as const;
export type OrderSource = (typeof OrderSource)[keyof typeof OrderSource];

/** Dine in or takeaway (Prompt 22). Orders taken at a table are DINE_IN. */
export const OrderType = {
  DINE_IN: 'DINE_IN',
  TAKEAWAY: 'TAKEAWAY',
} as const;
export type OrderType = (typeof OrderType)[keyof typeof OrderType];

export const LeadStatus = {
  NEW: 'NEW',
  CONTACTED: 'CONTACTED',
  DEMO: 'DEMO',
  WON: 'WON',
  LOST: 'LOST',
} as const;
export type LeadStatus = (typeof LeadStatus)[keyof typeof LeadStatus];
