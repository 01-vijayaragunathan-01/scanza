import type { OrderItemStatus } from './enums';
import type { BillUpdatedEventDto } from './bills';
import type { OrderDto, PublicOrderDto } from './types';

/**
 * Socket.io contract (SCANZAA.md "Realtime rooms", Rule 16: events are `domain:action`).
 * Server path: /socket. Shared by the API and the web client.
 */
export const SOCKET_PATH = '/socket';

export const rooms = {
  /** owner, manager, waiter (+ platform admins, view only) */
  staff: (restaurantId: string) => `restaurant:${restaurantId}:staff`,
  /** chef, manager (+ platform admins, view only) */
  kitchen: (restaurantId: string) => `restaurant:${restaurantId}:kitchen`,
  /** anyone browsing the public menu: live sold-out changes */
  menu: (restaurantId: string) => `restaurant:${restaurantId}:menu`,
  /** the customer devices at one table session */
  session: (sessionId: string) => `session:${sessionId}`,
  /** super admins */
  platformAdmins: 'platform:admins',
} as const;

export type ActivityEventDto = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  restaurantId: string | null;
  actorId: string;
  createdAt: string;
};

export type DishAvailabilityEventDto = {
  restaurantId: string;
  dishId: string;
  isAvailable: boolean;
};

export type OrderItemUpdatedEventDto = {
  restaurantId: string;
  orderId: string;
  /** null for orders without a table (Prompt 22). */
  sessionId: string | null;
  itemId: string;
  status: OrderItemStatus;
};

export type TableCalledEventDto = {
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  calledAt: string;
};

/** Staff rooms get the full order; the customer's session room gets the public view (no phone, no staff names). */
export type StaffOrderEventDto = { restaurantId: string; order: OrderDto };
export type SessionOrderEventDto = { order: PublicOrderDto };

export type SocketAck =
  { ok: true; rooms: string[] } | { ok: false; error: { code: string; message: string } };

export interface ServerToClientEvents {
  'order:created': (payload: StaffOrderEventDto | SessionOrderEventDto) => void;
  'order:updated': (payload: StaffOrderEventDto | SessionOrderEventDto) => void;
  'orderItem:updated': (payload: OrderItemUpdatedEventDto) => void;
  'table:called': (payload: TableCalledEventDto) => void;
  /** A bill was created, edited, paid or voided (staff room: billing screens refresh). Prompt 24. */
  'bill:updated': (payload: BillUpdatedEventDto) => void;
  'dish:availability': (payload: DishAvailabilityEventDto) => void;
  'activity:new': (payload: ActivityEventDto) => void;
  /** The access token behind this socket expired: refresh (POST /auth/refresh) and reconnect. */
  'auth:expired': () => void;
}

export interface ClientToServerEvents {
  'join:restaurant': (payload: { restaurantId: string }, ack: (res: SocketAck) => void) => void;
  'leave:restaurant': (payload: { restaurantId: string }, ack: (res: SocketAck) => void) => void;
  'join:session': (
    payload: { sessionId: string; qrToken: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'join:menu': (payload: { slug: string }, ack: (res: SocketAck) => void) => void;
}
