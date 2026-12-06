import type { OrderDto, OrderItemStatus } from '@renza/shared';

/**
 * Realtime event hooks (RENZA.md "Realtime rooms"). Services call these; until Prompt 11 wires
 * Socket.io they do nothing, so callers never need to change.
 */

export type PlatformActivityEvent = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  restaurantId: string | null;
  actorId: string;
  createdAt: string;
};

/** activity:new → room platform:admins. Stub until Prompt 11. */
export function emitPlatformActivity(_event: PlatformActivityEvent): void {
  // intentionally empty
}

export type DishAvailabilityEvent = { restaurantId: string; dishId: string; isAvailable: boolean };

/** dish:availability → restaurant rooms + tenant site. Stub until Prompt 11. */
export function emitDishAvailability(_event: DishAvailabilityEvent): void {
  // intentionally empty
}

// ---------- orders (Prompt 10; wired to Socket.io in Prompt 11) ----------

export type OrderEvent = { restaurantId: string; order: OrderDto };
export type OrderItemEvent = {
  restaurantId: string;
  orderId: string;
  sessionId: string;
  itemId: string;
  status: OrderItemStatus;
};
export type TableCalledEvent = {
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  calledAt: string;
};

/** order:created → restaurant:{id}:staff, :kitchen and the customer's session room. */
export function emitOrderCreated(_event: OrderEvent): void {
  // intentionally empty
}

/** order:updated (status changes, completion) → staff, kitchen, session rooms. */
export function emitOrderUpdated(_event: OrderEvent): void {
  // intentionally empty
}

/** orderItem:updated → kitchen, staff, session rooms. */
export function emitOrderItemUpdated(_event: OrderItemEvent): void {
  // intentionally empty
}

/** table:called → restaurant:{id}:staff. */
export function emitTableCalled(_event: TableCalledEvent): void {
  // intentionally empty
}
