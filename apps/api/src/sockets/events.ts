import {
  rooms,
  toPublicOrder,
  type ActivityEventDto,
  type BillUpdatedEventDto,
  type DishAvailabilityEventDto,
  type OrderDto,
  type OrderItemUpdatedEventDto,
  type TableCalledEventDto,
} from '@scanzaa/shared';
import { getIo } from './instance';

/**
 * Realtime emitters (SCANZAA.md "Realtime rooms"). Services call these after their change is committed;
 * they do nothing until the Socket.io server is started (server.ts → initSockets).
 */

export type PlatformActivityEvent = ActivityEventDto;
export type DishAvailabilityEvent = DishAvailabilityEventDto;
export type OrderEvent = { restaurantId: string; order: OrderDto };
export type OrderItemEvent = OrderItemUpdatedEventDto;
export type TableCalledEvent = TableCalledEventDto;

/** activity:new → platform:admins */
export function emitPlatformActivity(event: PlatformActivityEvent): void {
  getIo()?.to(rooms.platformAdmins).emit('activity:new', event);
}

/** dish:availability → staff, kitchen and public menu viewers of the restaurant */
export function emitDishAvailability(event: DishAvailabilityEvent): void {
  const rid = event.restaurantId;
  getIo()
    ?.to([rooms.staff(rid), rooms.kitchen(rid), rooms.menu(rid)])
    .emit('dish:availability', event);
}

function emitOrder(name: 'order:created' | 'order:updated', { restaurantId, order }: OrderEvent) {
  const io = getIo();
  if (!io) return;
  io.to([rooms.staff(restaurantId), rooms.kitchen(restaurantId)]).emit(name, {
    restaurantId,
    order,
  });
  // Orders without a table (kiosk, takeaway, counter) have no guest session to tell.
  if (order.sessionId)
    io.to(rooms.session(order.sessionId)).emit(name, { order: toPublicOrder(order) });
}

/** order:created → staff, kitchen (full order) and the table's session room (public view) */
export const emitOrderCreated = (event: OrderEvent) => emitOrder('order:created', event);

/** order:updated → staff, kitchen and session rooms (status changes, completion) */
export const emitOrderUpdated = (event: OrderEvent) => emitOrder('order:updated', event);

/** orderItem:updated → kitchen, staff and session rooms */
export function emitOrderItemUpdated(event: OrderItemEvent): void {
  const rid = event.restaurantId;
  getIo()
    ?.to([
      rooms.staff(rid),
      rooms.kitchen(rid),
      ...(event.sessionId ? [rooms.session(event.sessionId)] : []),
    ])
    .emit('orderItem:updated', event);
}

/** bill:updated → staff room (owner, manager, cashier billing screens refresh). Prompt 24. */
export function emitBillUpdated(event: BillUpdatedEventDto): void {
  getIo()?.to(rooms.staff(event.restaurantId)).emit('bill:updated', event);
}

/** table:called → staff (waiters, managers, owner) */
export function emitTableCalled(event: TableCalledEvent): void {
  getIo()?.to(rooms.staff(event.restaurantId)).emit('table:called', event);
}
