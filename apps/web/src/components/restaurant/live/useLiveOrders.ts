'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ACTIVE_ORDER_STATUSES,
  type OrderDto,
  type OrderStatus,
  type RestaurantDetailDto,
  type StaffOrderEventDto,
  type TableDto,
} from '@scanzaa/shared';
import { apiGet, apiGetPage } from '@/lib/api';
import { useSocketConnected, useSocketEvent, useSocketRoom } from '@/lib/socket';

export const isStaffEvent = (p: unknown): p is StaffOrderEventDto =>
  typeof p === 'object' && p !== null && 'restaurantId' in p && 'order' in p;

export const isActiveOrder = (o: Pick<OrderDto, 'status'>) =>
  (ACTIVE_ORDER_STATUSES as readonly OrderStatus[]).includes(o.status);

export const liveOrdersKey = (restaurantId: string) =>
  ['r', restaurantId, 'orders', 'live'] as const;

/** Every page of a list endpoint (limit 100 per page). */
export async function fetchAll<T>(url: string, params: Record<string, unknown> = {}): Promise<T[]> {
  const first = await apiGetPage<T>(url, { params: { ...params, limit: 100 } });
  const out = [...first.data];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    out.push(...(await apiGetPage<T>(url, { params: { ...params, limit: 100, page } })).data);
  }
  return out;
}

export type OrderChange = {
  order: OrderDto;
  /** Status before this event (undefined for a new order or one this screen didn't have). */
  previous?: OrderStatus;
  isNew: boolean;
};

/**
 * The restaurant's active orders (PLACED…READY), kept live from the staff/kitchen socket rooms:
 * order:created / order:updated replace the order in the cache (finished ones drop out), orderItem:updated
 * patches one item. After a reconnect the list is fetched again, so nothing missed while offline is lost.
 * `onChange` sees every order event with the previous status, for alerts (new order, ready, …).
 */
export function useLiveOrders(restaurantId: string, onChange?: (c: OrderChange) => void) {
  const qc = useQueryClient();
  const key = liveOrdersKey(restaurantId);
  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      fetchAll<OrderDto>(`/restaurants/${restaurantId}/orders`, { active: true, sort: 'asc' }),
    // Sockets do the work; this is a safety net.
    refetchInterval: 120_000,
  });

  useSocketRoom('join:restaurant', { restaurantId });
  const connected = useSocketConnected();

  // Refetch after a reconnect (not on the first connect: the query has just loaded).
  const wasConnected = useRef<boolean | null>(null);
  useEffect(() => {
    if (wasConnected.current === false && connected) {
      void qc.invalidateQueries({ queryKey: liveOrdersKey(restaurantId) });
    }
    wasConnected.current = connected;
  }, [connected, qc, restaurantId]);

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  const apply = (payload: unknown, isNew: boolean) => {
    if (!isStaffEvent(payload) || payload.restaurantId !== restaurantId) return;
    const o = payload.order;
    let previous: OrderStatus | undefined;
    qc.setQueryData<OrderDto[]>(key, (old) => {
      if (!old) return old;
      const prev = old.find((x) => x.id === o.id);
      previous = prev?.status;
      // An older event arriving late must not undo a newer one.
      if (prev && prev.updatedAt > o.updatedAt) return old;
      const rest = old.filter((x) => x.id !== o.id);
      return isActiveOrder(o)
        ? [...rest, o].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : rest;
    });
    onChangeRef.current?.({ order: o, previous, isNew });
  };
  useSocketEvent('order:created', (p) => apply(p, true));
  useSocketEvent('order:updated', (p) => apply(p, false));
  useSocketEvent('orderItem:updated', (e) => {
    if (e.restaurantId !== restaurantId) return;
    qc.setQueryData<OrderDto[]>(key, (old) =>
      old?.map((o) =>
        o.id === e.orderId
          ? {
              ...o,
              items: o.items.map((i) => (i.id === e.itemId ? { ...i, status: e.status } : i)),
            }
          : o,
      ),
    );
  });

  /** Put an API response into the cache right away (the socket echo then changes nothing). */
  const upsert = (o: OrderDto) =>
    qc.setQueryData<OrderDto[]>(key, (old) => {
      if (!old) return old;
      const rest = old.filter((x) => x.id !== o.id);
      return isActiveOrder(o)
        ? [...rest, o].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : rest;
    });

  return { orders: query.data ?? [], query, connected, upsert };
}

/** Restaurant detail (name, ordering mode, …), shared with the other dashboard screens. */
export function useRestaurantDetail(restaurantId: string) {
  return useQuery({
    queryKey: ['r', restaurantId, 'detail'],
    queryFn: () => apiGet<RestaurantDetailDto>(`/restaurants/${restaurantId}`),
    staleTime: 5 * 60_000,
  });
}

/** All tables (any member may read them), refreshed by order events elsewhere. */
export function useTables(restaurantId: string) {
  return useQuery({
    queryKey: ['r', restaurantId, 'tables', 'all'],
    queryFn: () => fetchAll<TableDto>(`/restaurants/${restaurantId}/tables`),
    refetchInterval: 60_000,
  });
}

/** Re-render every `ms` (elapsed timers). */
export function useNow(ms = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/** "4 min", "1 h 5 min" since an ISO time. */
export function elapsedLabel(fromIso: string, now: number): string {
  const mins = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

export const minutesSince = (iso: string, now: number) => (now - new Date(iso).getTime()) / 60_000;

/** Waiter calls from guests (table:called), remembered for a few minutes per table. */
export const CALL_VISIBLE_MS = 3 * 60_000;
export function useTableCalls(restaurantId: string, onCall?: (tableLabel: string) => void) {
  const [calls, setCalls] = useState<Record<string, number>>({});
  const onCallRef = useRef(onCall);
  useEffect(() => {
    onCallRef.current = onCall;
  });
  useSocketEvent('table:called', (e) => {
    if (e.restaurantId !== restaurantId) return;
    setCalls((c) => ({ ...c, [e.tableId]: Date.now() }));
    onCallRef.current?.(e.tableLabel);
  });
  const now = useNow(15_000);
  const active = useMemo(
    () =>
      new Set(
        Object.entries(calls)
          .filter(([, at]) => now - at < CALL_VISIBLE_MS)
          .map(([id]) => id),
      ),
    [calls, now],
  );
  const dismiss = (tableId: string) =>
    setCalls((c) => {
      const next = { ...c };
      delete next[tableId];
      return next;
    });
  return { called: active, dismiss };
}
