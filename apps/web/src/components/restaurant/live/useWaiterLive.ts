'use client';

import { orderPlaceLabel } from '@scanzaa/shared';
import { useQueryClient } from '@tanstack/react-query';
import type { OrderDto } from '@scanzaa/shared';
import { apiPatch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { toast } from '@/lib/toast';
import { useAlerts } from './alerts';
import { useLiveOrders, useTableCalls } from './useLiveOrders';

/** Orders a waiter looks after: taken by them, or customer orders nobody has been given yet. */
export const isMine = (o: OrderDto, userId: string | undefined) =>
  o.waiter ? o.waiter.id === userId : o.source === 'CUSTOMER_QR';

/**
 * Live data + alerts for the waiter screens: a toast for every new order; READY orders of mine (or unassigned)
 * → toast + sound + vibration; guest "Call waiter" → toast + sound + vibration and a badge on the table.
 */
export function useWaiterLive(restaurantId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const alerts = useAlerts();
  const live = useLiveOrders(restaurantId, ({ order: o, previous, isNew }) => {
    if (isNew) {
      // Orders I just took already got a "sent to the kitchen" toast.
      if (o.source === 'WAITER' && o.waiter?.id === user?.id) return;
      toast.info(`New order #${o.orderNumber} · ${orderPlaceLabel(o)}`, { id: `new-${o.id}` });
      // A new order may have opened a table session: refresh occupancy.
      void qc.invalidateQueries({ queryKey: ['r', restaurantId, 'tables'] });
    } else if (o.status === 'READY' && previous !== 'READY' && isMine(o, user?.id)) {
      toast.success(`#${o.orderNumber} for ${orderPlaceLabel(o)} is ready to serve`, {
        id: `ready-${o.id}`,
        duration: 8000,
      });
      alerts.alert('ready', true);
    }
  });
  const calls = useTableCalls(restaurantId, (label) => {
    toast.info(`${label} is calling a waiter`, { icon: '🔔', duration: 8000 });
    alerts.alert('call', true);
  });

  const markServed = async (o: OrderDto) => {
    try {
      live.upsert(
        await apiPatch<OrderDto>(`/restaurants/${restaurantId}/orders/${o.id}/status`, {
          status: 'SERVED',
        }),
      );
      toast.success(`#${o.orderNumber} served`);
    } catch (err) {
      toast.error(err);
      void live.query.refetch();
    }
  };

  return { ...live, ...calls, alerts, userId: user?.id, markServed };
}
