'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BellRing, ListChecks, Plus, Users } from 'lucide-react';
import {
  actingRestaurantRole,
  canTransitionOrder,
  Permission,
  type OrderDto,
  type TableDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth, usePermission } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatRelative, plural } from '@/lib/format';
import { LiveBadge, SoundToggle } from './LiveBits';
import { OrderCard } from './OrderCard';
import { OrderPicker } from './OrderPicker';
import { useNow, useRestaurantDetail, useTables } from './useLiveOrders';
import { useWaiterLive } from './useWaiterLive';

type TableState = 'attention' | 'occupied' | 'free';
const STATE_LABEL: Record<TableState, string> = {
  attention: 'Needs attention',
  occupied: 'Occupied',
  free: 'Free',
};

/** Waiter home (/r/[id]/waiter): tables at a glance, tap one to see its orders or take a new one. */
export function WaiterTables({ restaurantId }: { restaurantId: string }) {
  const live = useWaiterLive(restaurantId);
  const { orders, connected, called, dismiss, alerts, markServed, upsert } = live;
  const tables = useTables(restaurantId);
  const restaurant = useRestaurantDetail(restaurantId);
  const { membership, user } = useAuth();
  const role = actingRestaurantRole(user?.platformRole, membership(restaurantId)?.role);
  const canTake = usePermission(Permission.ORDER_TAKE, restaurantId);
  const canServe = canTransitionOrder(role, 'READY', 'SERVED');
  const waiterOrdering = restaurant.data?.waiterOrdering;
  const takingAllowed = canTake && waiterOrdering === true;
  const now = useNow(15_000);

  const byTable = useMemo(() => {
    const m = new Map<string, OrderDto[]>();
    // The grid is per table; orders without one (kiosk, takeaway, counter) are on Live orders instead.
    for (const o of orders) if (o.table) m.set(o.table.id, [...(m.get(o.table.id) ?? []), o]);
    return m;
  }, [orders]);

  const list = useMemo(
    () =>
      (tables.data ?? [])
        .filter((t) => t.isActive)
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    [tables.data],
  );
  const stateOf = (t: TableDto): TableState => {
    const os = byTable.get(t.id) ?? [];
    if (called.has(t.id) || os.some((o) => o.status === 'READY' || o.status === 'PLACED')) {
      return 'attention';
    }
    return t.openSession || os.length > 0 ? 'occupied' : 'free';
  };

  const [openId, setOpenId] = useState<string | null>(null);
  const [picking, setPicking] = useState<TableDto | null>(null);
  const open = list.find((t) => t.id === openId) ?? null;
  const openOrders = open ? (byTable.get(open.id) ?? []) : [];

  const counts = list.reduce((acc, t) => ({ ...acc, [stateOf(t)]: acc[stateOf(t)] + 1 }), {
    attention: 0,
    occupied: 0,
    free: 0,
  } as Record<TableState, number>);

  return (
    <>
      <PageHeader
        title="Tables"
        description={
          waiterOrdering === false
            ? 'Guests order themselves here (QR or kiosk); you serve and help.'
            : 'Tap a table to see its orders or take a new one.'
        }
        actions={
          <>
            <LiveBadge connected={connected} />
            <SoundToggle {...alerts} setSound={(on) => void alerts.setSound(on)} />
          </>
        }
      />

      {tables.isPending ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          title="No tables yet"
          description="An owner or manager adds tables under Tables & QR."
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {counts.attention > 0 && (
              <span className="font-medium text-amber-800 dark:text-amber-300">
                {counts.attention} need attention ·{' '}
              </span>
            )}
            {counts.occupied} occupied · {counts.free} free
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {list.map((t) => {
              const state = stateOf(t);
              const os = byTable.get(t.id) ?? [];
              const ready = os.filter((o) => o.status === 'READY').length;
              const calling = called.has(t.id);
              return (
                <li key={t.id}>
                  <Button
                    variant="outline"
                    onClick={() => setOpenId(t.id)}
                    aria-label={`${t.label}: ${STATE_LABEL[state]}${calling ? ', calling a waiter' : ''}${ready ? `, ${plural(ready, 'order')} ready` : ''}`}
                    className={cn(
                      'h-28 w-full flex-col items-start justify-between rounded-2xl p-3 text-left',
                      state === 'attention' &&
                        'border-amber-400 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/20',
                      state === 'occupied' &&
                        'border-brand-300 bg-brand-50/60 dark:border-brand-500/40 dark:bg-brand-500/15',
                    )}
                  >
                    <span className="flex w-full items-start justify-between gap-2">
                      <span className="text-2xl font-bold">{t.label}</span>
                      {calling && (
                        <BellRing
                          className="size-5 text-amber-700 motion-safe:animate-bounce dark:text-amber-300"
                          aria-hidden
                        />
                      )}
                    </span>
                    <span className="flex w-full items-center justify-between gap-2 text-xs">
                      <span
                        className={cn(
                          'font-semibold',
                          state === 'attention' && 'text-amber-800 dark:text-amber-300',
                          state === 'occupied' && 'text-brand-800 dark:text-brand-300',
                          state === 'free' && 'text-muted',
                        )}
                      >
                        {calling ? 'Calling' : ready ? `${ready} ready` : STATE_LABEL[state]}
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted">
                        {os.length > 0 ? (
                          plural(os.length, 'order')
                        ) : (
                          <>
                            <Users className="size-3.5" aria-hidden /> {t.seats}
                          </>
                        )}
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="mt-6">
            <Button asChild variant="secondary" leftIcon={<ListChecks />}>
              <Link href={`/r/${restaurantId}/waiter/orders`}>All my orders</Link>
            </Button>
          </div>
        </>
      )}

      <Drawer
        open={open !== null && picking === null}
        onClose={() => setOpenId(null)}
        title={open?.label ?? ''}
        description={
          open
            ? open.openSession
              ? `Occupied · seated ${formatRelative(open.openSession.openedAt)}`
              : 'Free'
            : undefined
        }
        footer={
          open && takingAllowed ? (
            <Button
              className="w-full sm:w-auto"
              leftIcon={<Plus />}
              onClick={() => setPicking(open)}
            >
              Take order
            </Button>
          ) : undefined
        }
      >
        {open && called.has(open.id) && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
            <span className="flex items-center gap-2 font-medium">
              <BellRing className="size-5" aria-hidden /> Guests are calling a waiter
            </span>
            <Button size="sm" variant="outline" onClick={() => dismiss(open.id)}>
              On my way
            </Button>
          </div>
        )}
        {openOrders.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            No orders in progress at this table.
          </p>
        ) : (
          <ul className="space-y-3">
            {openOrders.map((o) => (
              <li key={o.id}>
                <OrderCard
                  order={o}
                  now={now}
                  highlight={o.status === 'READY'}
                  actions={
                    o.status === 'READY' && canServe ? (
                      <Button size="sm" onClick={() => void markServed(o)}>
                        Mark served
                      </Button>
                    ) : undefined
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Drawer>

      <OrderPicker
        restaurantId={restaurantId}
        table={picking}
        taxPercent={restaurant.data?.taxPercent ?? 0}
        pricesIncludeTax={restaurant.data?.pricesIncludeTax ?? false}
        onClose={() => setPicking(null)}
        onPlaced={(o) => {
          upsert(o);
          void tables.refetch();
        }}
      />
    </>
  );
}
