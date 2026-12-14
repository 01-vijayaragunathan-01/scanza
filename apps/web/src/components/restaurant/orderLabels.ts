import type { OrderStatus } from '@scanzaa/shared';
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

/** Source names live in @scanzaa/shared (KIOSK / COUNTER added in Prompt 22). */
export { ORDER_SOURCE_LABEL, ORDER_TYPE_LABEL } from '@scanzaa/shared';
