'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChefHat, Flame, Maximize, Minimize, Soup } from 'lucide-react';
import {
  actingRestaurantRole,
  canTransitionOrder,
  Permission,
  type OrderDto,
  type OrderItemDto,
  type OrderItemStatus,
  type OrderStatus,
  ORDER_SOURCE_LABEL,
  orderPlaceLabel,
} from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiPatch } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { toast } from '@/lib/toast';
import { useAlerts } from './alerts';
import { Elapsed, ITEM_STATUS_LABEL, LiveBadge, SoundToggle } from './LiveBits';
import { SoldOutDrawer } from './SoldOutDrawer';
import { useLiveOrders, useNow } from './useLiveOrders';

type Column = { id: 'new' | 'preparing' | 'ready'; title: string; statuses: OrderStatus[] };
const COLUMNS: Column[] = [
  { id: 'new', title: 'New', statuses: ['PLACED', 'ACCEPTED'] },
  { id: 'preparing', title: 'Preparing', statuses: ['PREPARING'] },
  { id: 'ready', title: 'Ready', statuses: ['READY'] },
];
const NEXT_ITEM: Partial<Record<OrderItemStatus, OrderItemStatus>> = {
  PENDING: 'PREPARING',
  PREPARING: 'READY',
};

/**
 * Kitchen display (/r/[id]/kitchen): New / Preparing / Ready columns, tap an item to move it on (the order
 * follows: first item started → Preparing, all ready → Ready). Dark, full-screen capable, sound for new orders.
 */
export function KitchenBoard({ restaurantId }: { restaurantId: string }) {
  const { membership, user } = useAuth();
  const role = actingRestaurantRole(user?.platformRole, membership(restaurantId)?.role);
  const canItems = usePermission(Permission.ORDER_ITEM_STATUS, restaurantId);
  const canSoldOut = usePermission(Permission.DISH_AVAILABILITY, restaurantId);
  const { alert, soundOn, soundWanted, setSound } = useAlerts();
  const now = useNow(15_000);

  const { orders, query, connected, upsert } = useLiveOrders(restaurantId, (c) => {
    const o = c.order;
    if (c.isNew) {
      toast.info(`New order #${o.orderNumber} · ${orderPlaceLabel(o)}`, { id: `new-${o.id}` });
      alert('new');
    } else if (c.previous === 'PLACED' && o.status === 'ACCEPTED') {
      toast.info(`Order #${o.orderNumber} accepted · ${orderPlaceLabel(o)}`, { id: `acc-${o.id}` });
      alert('new');
    }
  });

  const [busy, setBusy] = useState<Set<string>>(new Set());
  const run = async (key: string, fn: () => Promise<OrderDto>) => {
    setBusy((s) => new Set(s).add(key));
    try {
      upsert(await fn());
    } catch (err) {
      toast.error(err);
      void query.refetch();
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(key);
        return n;
      });
    }
  };
  const base = `/restaurants/${restaurantId}`;
  const advanceItem = (o: OrderDto, i: OrderItemDto) => {
    const to = NEXT_ITEM[i.status];
    if (!to) return;
    void run(i.id, () => apiPatch<OrderDto>(`${base}/order-items/${i.id}/status`, { status: to }));
  };
  const setStatus = (o: OrderDto, status: OrderStatus) =>
    void run(o.id, () => apiPatch<OrderDto>(`${base}/orders/${o.id}/status`, { status }));

  // Full screen (the kitchen tablet): the board itself, not the dashboard around it.
  const boardRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === boardRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void boardRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const [mobileCol, setMobileCol] = useState<Column['id']>('new');

  return (
    <div
      ref={boardRef}
      // The kitchen screen is always dark (easy on the eyes by the stove): Scanzaa dark tokens whatever the theme.
      data-theme="dark"
      className={cn(
        'flex flex-col overflow-hidden bg-background text-ink',
        full ? 'h-dvh' : 'min-h-[calc(100dvh-8.5rem)] rounded-2xl',
      )}
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <ChefHat className="size-6 text-brand-400" aria-hidden />
        <h1 className="mr-auto font-heading text-3xl">Kitchen</h1>
        <LiveBadge connected={connected} dark />
        <SoundToggle
          soundOn={soundOn}
          soundWanted={soundWanted}
          setSound={(on) => void setSound(on)}
          className={soundOn ? 'border-ink/15 bg-card text-ink hover:bg-ink/10' : ''}
        />
        {canSoldOut && (
          <Button
            size="sm"
            variant="outline"
            className="border-ink/15 bg-card text-ink hover:bg-ink/10"
            leftIcon={<Soup />}
            onClick={() => setSoldOutOpen(true)}
          >
            Sold out
          </Button>
        )}
        <Button
          size="icon"
          variant="ghost"
          className="size-9 text-ink/90 hover:bg-ink/10"
          onClick={toggleFull}
          aria-label={full ? 'Exit full screen' : 'Full screen'}
          title={full ? 'Exit full screen' : 'Full screen'}
        >
          {full ? <Minimize /> : <Maximize />}
        </Button>
      </header>

      {/* Phones: one column at a time */}
      <div
        className="flex gap-1 border-b border-line p-2 md:hidden"
        role="group"
        aria-label="Column"
      >
        {COLUMNS.map((c) => {
          const n = orders.filter((o) => c.statuses.includes(o.status)).length;
          return (
            <Button
              key={c.id}
              size="sm"
              variant="ghost"
              aria-pressed={mobileCol === c.id}
              onClick={() => setMobileCol(c.id)}
              className={cn(
                'flex-1 text-ink/75 hover:bg-ink/10',
                mobileCol === c.id && 'bg-brand-700 text-white hover:bg-brand-700',
              )}
            >
              {c.title} · {n}
            </Button>
          );
        })}
      </div>

      {query.isPending ? (
        <div className="grid flex-1 gap-4 p-4 md:grid-cols-3">
          {COLUMNS.map((c) => (
            <Skeleton key={c.id} className="h-64 bg-ink/10" />
          ))}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 p-4 md:grid-cols-3">
          {COLUMNS.map((c) => {
            const list = orders.filter((o) => c.statuses.includes(o.status));
            return (
              <section
                key={c.id}
                aria-labelledby={`col-${c.id}`}
                className={cn(
                  'min-h-0 flex-col rounded-xl bg-surface md:flex',
                  mobileCol === c.id ? 'flex' : 'hidden',
                )}
              >
                <h2
                  id={`col-${c.id}`}
                  className="flex items-center justify-between px-3 pt-3 pb-2 text-sm font-semibold tracking-wide text-ink/75 uppercase"
                >
                  {c.title}
                  <span className="rounded-full bg-ink/10 px-2 py-0.5 text-xs tabular-nums">
                    {list.length}
                  </span>
                </h2>
                <ol className="flex-1 space-y-3 overflow-y-auto px-3 pb-3">
                  {list.length === 0 && (
                    <li className="rounded-lg border border-dashed border-ink/15 px-3 py-8 text-center text-sm text-muted">
                      {c.id === 'new'
                        ? 'No new orders'
                        : c.id === 'preparing'
                          ? 'Nothing cooking'
                          : 'Nothing waiting'}
                    </li>
                  )}
                  {list.map((o) => (
                    <li key={o.id}>
                      <TicketCard
                        order={o}
                        now={now}
                        canItems={canItems}
                        canAccept={canTransitionOrder(role, 'PLACED', 'ACCEPTED')}
                        canStart={canTransitionOrder(role, 'ACCEPTED', 'PREPARING')}
                        canReady={canTransitionOrder(role, 'PREPARING', 'READY')}
                        busy={busy}
                        onItem={(i) => advanceItem(o, i)}
                        onStatus={(s) => setStatus(o, s)}
                      />
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}

      {canSoldOut && (
        <SoldOutDrawer
          restaurantId={restaurantId}
          open={soldOutOpen}
          onClose={() => setSoldOutOpen(false)}
        />
      )}
    </div>
  );
}

function TicketCard({
  order: o,
  now,
  canItems,
  canAccept,
  canStart,
  canReady,
  busy,
  onItem,
  onStatus,
}: {
  order: OrderDto;
  now: number;
  canItems: boolean;
  canAccept: boolean;
  canStart: boolean;
  canReady: boolean;
  busy: Set<string>;
  onItem: (i: OrderItemDto) => void;
  onStatus: (s: OrderStatus) => void;
}) {
  const awaiting = o.status === 'PLACED';
  const itemsEditable = canItems && (o.status === 'ACCEPTED' || o.status === 'PREPARING');
  const count = o.items.reduce((n, i) => n + i.quantity, 0);
  return (
    <article
      aria-labelledby={`t-${o.id}`}
      className={cn(
        'rounded-lg border bg-card p-3 shadow-sm',
        o.status === 'READY'
          ? 'border-emerald-600/60'
          : awaiting
            ? 'border-ink/15 border-dashed'
            : 'border-ink/15',
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`t-${o.id}`} className="text-lg leading-tight font-bold">
            {orderPlaceLabel(o)}
            <span className="ml-2 text-sm font-medium text-muted">#{o.orderNumber}</span>
          </h3>
          <p className="text-xs text-muted">
            {o.waiter?.name ?? `${ORDER_SOURCE_LABEL[o.source]} order`} · {plural(count, 'item')}
          </p>
        </div>
        <Elapsed since={o.createdAt} now={now} dark />
      </header>
      {o.note && (
        <p className="mt-2 rounded-md bg-amber-500/10 px-2 py-1 text-sm text-amber-100">
          “{o.note}”
        </p>
      )}
      {awaiting && <p className="mt-2 text-sm text-ink/75">Waiting for a manager to accept.</p>}

      <ul className="mt-3 space-y-1.5">
        {o.items.map((i) => {
          const next = NEXT_ITEM[i.status];
          const label = (
            <>
              <span className="w-7 shrink-0 text-right font-bold tabular-nums">{i.quantity}×</span>
              <span className="min-w-0 flex-1 text-left">
                <span
                  className={cn('font-medium', i.status === 'READY' && 'text-muted line-through')}
                >
                  {i.name}
                </span>
                {i.note && <span className="block text-xs text-amber-200">“{i.note}”</span>}
              </span>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
                  i.status === 'READY' && 'bg-emerald-500/20 text-emerald-200',
                  i.status === 'PREPARING' && 'bg-amber-500/20 text-amber-100',
                  i.status === 'PENDING' && 'bg-ink/15 text-ink/90',
                )}
              >
                {i.status === 'READY' ? (
                  <Check className="size-3" aria-hidden />
                ) : i.status === 'PREPARING' ? (
                  <Flame className="size-3" aria-hidden />
                ) : null}
                {ITEM_STATUS_LABEL[i.status]}
              </span>
            </>
          );
          return (
            <li key={i.id}>
              {itemsEditable && next ? (
                <Button
                  variant="ghost"
                  className="h-auto min-h-11 w-full justify-start gap-2 px-2 py-1.5 text-left whitespace-normal text-ink hover:bg-ink/10"
                  onClick={() => onItem(i)}
                  loading={busy.has(i.id)}
                  aria-label={`${i.quantity} × ${i.name}: ${ITEM_STATUS_LABEL[i.status]}. Mark ${ITEM_STATUS_LABEL[next].toLowerCase()}`}
                >
                  {label}
                </Button>
              ) : (
                <div className="flex min-h-11 items-center gap-2 px-2 py-1.5">{label}</div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2">
        {awaiting && canAccept && (
          <Button size="sm" loading={busy.has(o.id)} onClick={() => onStatus('ACCEPTED')}>
            Accept
          </Button>
        )}
        {o.status === 'ACCEPTED' && canStart && (
          <Button size="sm" loading={busy.has(o.id)} onClick={() => onStatus('PREPARING')}>
            Start all
          </Button>
        )}
        {o.status === 'PREPARING' && canReady && (
          <Button size="sm" loading={busy.has(o.id)} onClick={() => onStatus('READY')}>
            All ready
          </Button>
        )}
        {o.status === 'READY' && (
          <p className="text-sm text-emerald-200">Waiting for a waiter to serve.</p>
        )}
      </div>
    </article>
  );
}
