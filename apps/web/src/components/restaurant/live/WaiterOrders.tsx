'use client';

import { useMemo, useState } from 'react';
import {
  actingRestaurantRole,
  canTransitionOrder,
  type OrderDto,
  type OrderStatus,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { LiveBadge, SoundToggle } from './LiveBits';
import { OrderCard } from './OrderCard';
import { useNow } from './useLiveOrders';
import { isMine, useWaiterLive } from './useWaiterLive';

/** Ready first (they're waiting to be carried out), then the rest oldest first. */
const RANK: Partial<Record<OrderStatus, number>> = {
  READY: 0,
  PLACED: 1,
  ACCEPTED: 2,
  PREPARING: 3,
};
const sortForWaiter = (a: OrderDto, b: OrderDto) =>
  (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) || a.createdAt.localeCompare(b.createdAt);

/** /r/[id]/waiter/orders: my orders (taken by me, or QR orders nobody has been given), ready ones on top. */
export function WaiterOrders({ restaurantId }: { restaurantId: string }) {
  const { orders, query, connected, alerts, markServed, userId } = useWaiterLive(restaurantId);
  const { membership, user } = useAuth();
  const canServe = canTransitionOrder(
    actingRestaurantRole(user?.platformRole, membership(restaurantId)?.role),
    'READY',
    'SERVED',
  );
  const now = useNow(15_000);
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [serving, setServing] = useState<Set<string>>(new Set());

  const mine = useMemo(() => orders.filter((o) => isMine(o, userId)), [orders, userId]);
  const shown = useMemo(
    () => [...(scope === 'mine' ? mine : orders)].sort(sortForWaiter),
    [scope, mine, orders],
  );
  const readyCount = shown.filter((o) => o.status === 'READY').length;

  const serve = async (o: OrderDto) => {
    setServing((s) => new Set(s).add(o.id));
    await markServed(o);
    setServing((s) => {
      const n = new Set(s);
      n.delete(o.id);
      return n;
    });
  };

  return (
    <>
      <PageHeader
        title="My orders"
        description="Ready orders are on top. You get a sound and a buzz when one of yours is ready."
        actions={
          <>
            <LiveBadge connected={connected} />
            <SoundToggle {...alerts} setSound={(on) => void alerts.setSound(on)} />
          </>
        }
      />
      <div
        className="mb-4 flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Which orders"
      >
        {(
          [
            ['mine', `Mine · ${mine.length}`],
            ['all', `All active · ${orders.length}`],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={scope === id ? 'primary' : 'outline'}
            aria-pressed={scope === id}
            onClick={() => setScope(id)}
          >
            {label}
          </Button>
        ))}
        {readyCount > 0 && (
          <span
            className="ml-auto text-sm font-medium text-emerald-800 dark:text-emerald-300"
            aria-live="polite"
          >
            {readyCount} ready to serve
          </span>
        )}
      </div>

      {query.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          title={scope === 'mine' ? 'Nothing for you right now' : 'No active orders'}
          description="New and ready orders show up here as they happen."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((o) => {
            const ready = o.status === 'READY';
            return (
              <li key={o.id} className={cn(ready && 'motion-safe:animate-pop-in')}>
                <OrderCard
                  order={o}
                  now={now}
                  highlight={ready && isMine(o, userId)}
                  actions={
                    ready && canServe ? (
                      <Button size="sm" loading={serving.has(o.id)} onClick={() => void serve(o)}>
                        Mark served
                      </Button>
                    ) : undefined
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
