'use client';

import { orderPlaceLabel, Permission, type RestaurantBillingDto } from '@scanzaa/shared';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ClipboardList,
  IndianRupee,
  LayoutGrid,
  Receipt,
  Timer,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type {
  OrderDto,
  RestaurantAnalyticsDto,
  StaffOrderEventDto,
  StatsRange,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiGet, apiGetPage, getErrorMessage } from '@/lib/api';
import { formatNumber, formatPrice, formatRelative, plural, todayIst } from '@/lib/format';
import { useSocketConnected, useSocketEvent, useSocketRoom } from '@/lib/socket';
import { ORDER_SOURCE_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from './orderLabels';
import { RANGE_LABEL, RangePicker } from './RangePicker';
import { billingKey } from './billing/BillingSettings';
import { ComplianceReminder } from './billing/ComplianceReminder';
import { usePermission } from '@/lib/auth';

const FEED_SIZE = 12;

const isStaffEvent = (p: unknown): p is StaffOrderEventDto =>
  typeof p === 'object' && p !== null && 'restaurantId' in p && 'order' in p;

/** /r/[restaurantId] for owners, managers and admins (SCANZAA.md Prompt 17). */
export function RestaurantOverview({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const [range, setRange] = useState<StatsRange>('today');
  const summaryKey = ['r', restaurantId, 'analytics', range] as const;
  const feedKey = ['r', restaurantId, 'orders', 'feed'] as const;

  // FSSAI / GSTIN reminders (Prompt 23); only the Owner (and admins) get the link to fix them.
  const billing = useQuery({
    queryKey: billingKey(restaurantId),
    queryFn: () => apiGet<RestaurantBillingDto>(`/restaurants/${restaurantId}/billing`),
    staleTime: 5 * 60_000,
  });
  const canEditBilling = usePermission(Permission.BILLING_SETTINGS, restaurantId);

  const summary = useQuery({
    queryKey: summaryKey,
    queryFn: () =>
      apiGet<RestaurantAnalyticsDto>(`/restaurants/${restaurantId}/analytics/summary`, {
        params: { range },
      }),
    refetchInterval: 60_000,
  });
  const feed = useQuery({
    queryKey: feedKey,
    queryFn: async () =>
      (
        await apiGetPage<OrderDto>(`/restaurants/${restaurantId}/orders`, {
          params: { date: todayIst(), limit: FEED_SIZE, sort: 'desc' },
        })
      ).data,
  });

  // Live: new and changed orders land in the feed at once; the numbers catch up a moment later.
  useSocketRoom('join:restaurant', { restaurantId });
  const connected = useSocketConnected();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const onOrder = (payload: unknown, isNew: boolean) => {
    if (!isStaffEvent(payload) || payload.restaurantId !== restaurantId) return;
    const o = payload.order;
    qc.setQueryData<OrderDto[]>(feedKey, (old = []) => {
      const rest = old.filter((x) => x.id !== o.id);
      return isNew || rest.length !== old.length
        ? [o, ...rest].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, FEED_SIZE)
        : old;
    });
    if (isNew) setFresh((s) => new Set(s).add(o.id));
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(
      () => void qc.invalidateQueries({ queryKey: ['r', restaurantId, 'analytics'] }),
      1500,
    );
  };
  useSocketEvent('order:created', (p) => onOrder(p, true));
  useSocketEvent('order:updated', (p) => onOrder(p, false));
  useEffect(
    () => () => {
      if (pending.current) clearTimeout(pending.current);
    },
    [],
  );

  const s = summary.data;
  const period = RANGE_LABEL[range].toLowerCase();
  const maxQty = Math.max(1, ...(s?.topDishes.map((d) => d.quantity) ?? [1]));

  return (
    <>
      <PageHeader
        title="Overview"
        description="How the restaurant is doing, and orders as they come in."
        actions={<RangePicker value={range} onChange={setRange} label="Period for the numbers" />}
      />
      {billing.data && (
        <div className="mb-6">
          <ComplianceReminder billing={billing.data} showLink={canEditBilling} />
        </div>
      )}

      {summary.isError ? (
        <EmptyState
          title="Couldn’t load the numbers"
          description={getErrorMessage(summary.error)}
          action={
            <Button variant="outline" onClick={() => void summary.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile
            label={`Orders · ${period}`}
            icon={Receipt}
            value={s && formatNumber(s.orders)}
            note={
              s && s.cancelledOrders > 0 ? `${s.cancelledOrders} cancelled, not counted` : undefined
            }
          />
          <Tile
            label={`Revenue · ${period}`}
            icon={IndianRupee}
            value={s && formatPrice(s.revenuePaise)}
            note={
              s && s.avgOrderPaise !== null
                ? `${formatPrice(s.avgOrderPaise)} per order`
                : 'Incl. tax and open bills'
            }
          />
          <Tile
            label="Tables occupied now"
            icon={LayoutGrid}
            value={s && `${s.tables.occupied} / ${s.tables.total}`}
            note={s && s.tables.total === 0 ? 'Add tables to start taking orders' : undefined}
            href={`/r/${restaurantId}/tables`}
          />
          <Tile
            label="Orders in progress"
            icon={Timer}
            value={s && formatNumber(s.activeOrders)}
            note="Not served yet"
          />
        </div>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section
          aria-labelledby="top-dishes"
          className="rounded-2xl border border-line bg-card p-5 shadow-card"
        >
          <h2 id="top-dishes" className="font-heading text-lg font-semibold">
            Top dishes
          </h2>
          <p className="mb-4 text-sm text-muted">By quantity ordered · {period}</p>
          {!s ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : s.topDishes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">
              No orders {range === 'today' ? 'yet today' : 'in this period'}.
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {s.topDishes.map((d, i) => (
                <li key={d.dishId}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium">
                      <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>
                      {d.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">
                      <span className="font-semibold text-ink">{d.quantity}</span> sold ·{' '}
                      {formatPrice(d.revenuePaise)}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-surface" aria-hidden>
                    <div
                      className="h-full rounded-full bg-brand-600"
                      style={{ width: `${(d.quantity / maxQty) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section
          aria-labelledby="live-feed"
          className="rounded-2xl border border-line bg-card p-5 shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="live-feed" className="font-heading text-lg font-semibold">
              Today’s orders
            </h2>
            <Badge tone={connected ? 'success' : 'neutral'} dot>
              {connected ? 'Live' : 'Connecting…'}
            </Badge>
          </div>
          <p className="mb-4 text-sm text-muted">Newest first · updates as orders come in</p>
          {feed.isPending ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : feed.isError ? (
            <p className="text-sm text-danger">
              Couldn’t load orders: {getErrorMessage(feed.error)}
            </p>
          ) : feed.data.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed />}
              title="No orders yet today"
              description="They appear here the moment a guest or waiter places one."
              className="py-8"
            />
          ) : (
            <ul className="divide-y divide-line" aria-live="polite" aria-relevant="additions">
              {feed.data.map((o) => (
                <li
                  key={o.id}
                  className={`flex items-center gap-3 py-3 ${fresh.has(o.id) ? 'motion-safe:animate-pop-in' : ''}`}
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 font-heading text-sm font-bold text-brand-800 dark:bg-brand-500/15 dark:text-brand-300">
                    #{o.orderNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {orderPlaceLabel(o)} ·{' '}
                      {plural(
                        o.items.reduce((n, i) => n + i.quantity, 0),
                        'item',
                      )}
                      <span className="font-normal text-muted">
                        {' '}
                        · {ORDER_SOURCE_LABEL[o.source]}
                        {o.waiter ? ` (${o.waiter.name})` : ''}
                      </span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                    <span className="text-xs tabular-nums text-muted">
                      {formatPrice(o.totalPaise)} · {formatRelative(o.createdAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 border-t border-line pt-3">
            <Button variant="ghost" size="sm" leftIcon={<ClipboardList />} asChild>
              <Link href={`/r/${restaurantId}/orders`}>All live orders</Link>
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}

function Tile({
  label,
  icon: Icon,
  value,
  note,
  href,
}: {
  label: string;
  icon: LucideIcon;
  value: string | undefined;
  note?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      {value === undefined ? (
        <Skeleton className="mt-2 h-9 w-24" />
      ) : (
        <p className="mt-1 font-heading text-3xl font-bold tabular-nums text-ink">{value}</p>
      )}
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    </>
  );
  const cls = 'block rounded-2xl border border-line bg-card p-5 shadow-card';
  return href ? (
    <Link
      href={href}
      className={`${cls} transition-colors hover:border-brand-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:hover:border-brand-500/40`}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
