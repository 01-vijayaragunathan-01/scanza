import type { OrderSource, OrderStatus } from '@scanzaa/shared';
import type { BadgeTone } from '@/components/ui/Badge';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'New',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  SERVED: 'Served',
  COMPLETED: 'Paid',
  CANCELLED: 'Cancelled',
};

export const ORDER_STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  PLACED: 'info',
  ACCEPTED: 'brand',
  PREPARING: 'warning',
  READY: 'success',
  SERVED: 'neutral',
  COMPLETED: 'neutral',
  CANCELLED: 'danger',
};

export const ORDER_SOURCE_LABEL: Record<OrderSource, string> = {
  CUSTOMER_QR: 'QR',
  WAITER: 'Waiter',
};
