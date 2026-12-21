import type { OrderItemStatus, OrderSource, OrderStatus, OrderType, RestaurantRole } from './enums';
import type { OrderDto, PublicOrderDto } from './types';

/**
 * Order lifecycle (SCANZAA.md "Order lifecycle"):
 * PLACED → ACCEPTED → PREPARING → READY → SERVED → COMPLETED, and CANCELLED from any step before SERVED.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED', 'CANCELLED'],
  SERVED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

/** Orders the kitchen/floor still has to act on. */
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
];

export const isValidOrderTransition = (from: OrderStatus, to: OrderStatus) =>
  ORDER_TRANSITIONS[from].includes(to);

/**
 * Who may move an order (Prompt 10): CHEF ACCEPTED→PREPARING→READY, WAITER READY→SERVED,
 * OWNER/MANAGER any valid transition (cancel needs a reason). Pass actingRestaurantRole(): the Super Admin acts as
 * an Owner (Prompt 29); Admins only view orders.
 */
export function canTransitionOrder(
  role: RestaurantRole | null | undefined,
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  if (!role || !isValidOrderTransition(from, to)) return false;
  switch (role) {
    case 'OWNER':
    case 'MANAGER':
      return true;
    case 'CASHIER':
      return false; // bills only (Prompt 21); never moves orders through the kitchen
    case 'CHEF':
      return (
        (from === 'ACCEPTED' && to === 'PREPARING') || (from === 'PREPARING' && to === 'READY')
      );
    case 'WAITER':
      return from === 'READY' && to === 'SERVED';
  }
}

/** Kitchen item steps: PENDING → PREPARING → READY (PENDING → READY allowed for quick items). */
export const ORDER_ITEM_TRANSITIONS: Record<OrderItemStatus, readonly OrderItemStatus[]> = {
  PENDING: ['PREPARING', 'READY'],
  PREPARING: ['READY'],
  READY: [],
};

/** Tax in paise, rounded to the nearest paisa. */
export const taxFor = (subtotalPaise: number, taxPercent: number) =>
  Math.round((subtotalPaise * taxPercent) / 100);

/** What customers may see of an order: no phone number, no staff names, no source. */
export function toPublicOrder(order: OrderDto): PublicOrderDto {
  const {
    customerPhone: _phone,
    waiter: _waiter,
    servedBy: _servedBy,
    source: _source,
    ...rest
  } = order;
  return rest;
}

// ---------- where an order is (Prompt 22) ----------

export const ORDER_SOURCE_LABEL: Record<OrderSource, string> = {
  CUSTOMER_QR: 'QR',
  WAITER: 'Waiter',
  KIOSK: 'Kiosk',
  COUNTER: 'Counter',
};
export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  DINE_IN: 'Dine in',
  TAKEAWAY: 'Takeaway',
};

/**
 * Short label for where an order goes, for cards, tickets and toasts: the table ("T4", "T4 · Takeaway") or, for
 * orders without a table, the channel and type ("Kiosk · Takeaway", "Counter · Dine in").
 */
export function orderPlaceLabel(o: {
  table: { label: string } | null;
  source: OrderSource;
  orderType: OrderType;
}): string {
  if (o.table) return o.orderType === 'TAKEAWAY' ? `${o.table.label} · Takeaway` : o.table.label;
  return `${ORDER_SOURCE_LABEL[o.source]} · ${ORDER_TYPE_LABEL[o.orderType]}`;
}
