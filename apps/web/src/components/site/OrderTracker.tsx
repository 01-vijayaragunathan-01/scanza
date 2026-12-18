'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ReceiptText } from 'lucide-react';
import {
  type OrderStatus,
  type PublicOrderDto,
  type PublicSessionOrdersDto,
} from '@scanzaa/shared';
import { ApiError, apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/format';
import { useSocketConnected, useSocketEvent, useSocketRoom } from '@/lib/socket';
import { CallWaiterButton } from './TableBits';
import { useTable, type TableContext } from './store';

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'PLACED', label: 'Placed' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'PREPARING', label: 'Cooking' },
  { status: 'READY', label: 'Ready' },
  { status: 'SERVED', label: 'Served' },
];
const STEP_INDEX: Partial<Record<OrderStatus, number>> = {
  PLACED: 0,
  ACCEPTED: 1,
  PREPARING: 2,
  READY: 3,
  SERVED: 4,
  COMPLETED: 4,
};
const HEADLINE: Record<OrderStatus, string> = {
  PLACED: 'Waiting for the restaurant to accept',
  ACCEPTED: 'Accepted — the kitchen will start soon',
  PREPARING: 'Being prepared',
  READY: 'Ready — on its way to your table',
  SERVED: 'Served. Enjoy your meal!',
  COMPLETED: 'Served. Enjoy your meal!',
  CANCELLED: 'Cancelled',
};

/** Session totals from the orders (excluding cancelled), so live updates keep the bill right. */
function totalsOf(orders: PublicOrderDto[]) {
  const subtotalPaise = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((n, o) => n + o.subtotalPaise, 0);
  const taxPaise = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((n, o) => n + o.taxPaise, 0);
  return { subtotalPaise, taxPaise, totalPaise: subtotalPaise + taxPaise };
}

/** /orders: this table's orders, updated live from the session room. */
export function OrderTracker({
  slug,
  currency,
  taxPercent,
  pricesIncludeTax = false,
}: {
  slug: string;
  currency: string;
  taxPercent: number;
  pricesIncludeTax?: boolean;
}) {
  const table = useTable(slug);
  if (table === undefined) return <Shell />;
  if (!table?.sessionId) {
    return (
      <Shell>
        <Empty
          title="No orders yet"
          message={
            table
              ? 'Orders you place from this table show up here.'
              : 'Scan the QR code on your table to order and follow your food here.'
          }
          table={table}
        />
      </Shell>
    );
  }
  return (
    <Tracker
      key={table.sessionId}
      table={{ ...table, sessionId: table.sessionId }}
      currency={currency}
      taxPercent={taxPercent}
      pricesIncludeTax={pricesIncludeTax}
    />
  );
}

function Tracker({
  table,
  currency,
  taxPercent,
  pricesIncludeTax,
}: {
  table: TableContext & { sessionId: string };
  currency: string;
  taxPercent: number;
  pricesIncludeTax: boolean;
}) {
  const qc = useQueryClient();
  const key = ['site-session', table.sessionId] as const;
  const q = useQuery({
    queryKey: key,
    queryFn: () =>
      apiGet<PublicSessionOrdersDto>(`/public/sessions/${table.sessionId}/orders`, {
        params: { qrToken: table.qrToken },
      }),
    // Sockets carry the updates; this only catches anything missed while offline.
    refetchInterval: 120_000,
  });

  const connected = useSocketConnected();
  useSocketRoom('join:session', { sessionId: table.sessionId, qrToken: table.qrToken });

  const upsert = (order: PublicOrderDto) =>
    qc.setQueryData<PublicSessionOrdersDto>(key, (prev) => {
      if (!prev || order.sessionId !== prev.sessionId) return prev;
      const exists = prev.orders.some((o) => o.id === order.id);
      const orders = exists
        ? prev.orders.map((o) => (o.id === order.id ? order : o))
        : [...prev.orders, order];
      return { ...prev, orders, totals: totalsOf(orders) };
    });
  useSocketEvent('order:created', (e) => upsert(e.order as PublicOrderDto));
  useSocketEvent('order:updated', (e) => upsert(e.order as PublicOrderDto));
  useSocketEvent('orderItem:updated', (e) =>
    qc.setQueryData<PublicSessionOrdersDto>(key, (prev) =>
      prev && e.sessionId === prev.sessionId
        ? {
            ...prev,
            orders: prev.orders.map((o) =>
              o.id === e.orderId
                ? {
                    ...o,
                    items: o.items.map((i) => (i.id === e.itemId ? { ...i, status: e.status } : i)),
                  }
                : o,
            ),
          }
        : prev,
    ),
  );

  if (q.isPending) return <Shell />;
  if (q.isError) {
    const gone = q.error instanceof ApiError && q.error.status === 404;
    return (
      <Shell>
        <Empty
          title={gone ? 'This bill is closed' : 'Couldn’t load your orders'}
          message={
            gone
              ? 'Thanks for visiting! Scan the QR code on your table to order again.'
              : 'Check your connection and try again.'
          }
          table={gone ? null : table}
        />
      </Shell>
    );
  }

  const data = q.data;
  const newestFirst = [...data.orders].reverse();
  const totals = totalsOf(data.orders);

  return (
    <Shell
      badge={
        <span className="inline-flex items-center gap-1.5 text-xs text-(--t-muted)" role="status">
          <span
            aria-hidden
            className={cn(
              'size-2 rounded-full',
              connected ? 'bg-green-600 motion-safe:animate-pulse' : 'bg-amber-500',
            )}
          />
          {connected ? 'Live' : 'Reconnecting…'}
        </span>
      }
      subtitle={`${data.table.label}${data.isOpen ? '' : ' · bill closed'}`}
    >
      {newestFirst.length === 0 ? (
        <Empty
          title="No orders yet"
          message="Orders you place from this table show up here."
          table={table}
        />
      ) : (
        <>
          <ol className="space-y-4">
            {newestFirst.map((o) => (
              <li key={o.id}>
                <OrderCard order={o} currency={currency} />
              </li>
            ))}
          </ol>

          <section
            aria-labelledby="bill-title"
            className="mt-6 rounded-(--t-card-radius) border border-(--t-line) bg-(--t-surface) p-4"
          >
            <h2 id="bill-title" className="flex items-center gap-2 font-semibold">
              <ReceiptText className="size-4" aria-hidden /> Your bill so far
            </h2>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt>Items</dt>
                <dd className="tabular-nums">{formatPrice(totals.subtotalPaise, currency)}</dd>
              </div>
              {totals.taxPaise > 0 && (
                <div className="flex justify-between text-(--t-muted)">
                  <dt>
                    {pricesIncludeTax ? 'Includes' : ''} GST ({taxPercent}%)
                  </dt>
                  <dd className="tabular-nums">{formatPrice(totals.taxPaise, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatPrice(totals.totalPaise, currency)}</dd>
              </div>
            </dl>
            <p className="mt-1 text-xs text-(--t-muted)">Pay at the end of your meal.</p>
          </section>
        </>
      )}

      {data.isOpen && (
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/menu" className="t-btn btn-shine h-12 flex-1 basis-40 px-6 text-base">
            Order more
          </Link>
          <CallWaiterButton table={table} className="flex-1 basis-40" />
        </div>
      )}
    </Shell>
  );
}

function OrderCard({ order, currency }: { order: PublicOrderDto; currency: string }) {
  const cancelled = order.status === 'CANCELLED';
  const step = STEP_INDEX[order.status] ?? 0;
  const time = new Date(order.createdAt).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
  return (
    <article
      aria-labelledby={`o-${order.id}`}
      className="rounded-(--t-card-radius) border border-(--t-line) bg-(--t-bg) p-4 shadow-sm"
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2
          id={`o-${order.id}`}
          className="font-(family-name:--t-font-heading) text-lg font-semibold"
        >
          Order #{order.orderNumber}
        </h2>
        <span className="text-sm text-(--t-muted)">{time}</span>
      </header>
      <p className={cn('mt-1 text-sm font-medium', cancelled && 'text-red-700')} aria-live="polite">
        {HEADLINE[order.status]}
        {cancelled && order.cancelReason ? ` — ${order.cancelReason}` : ''}
      </p>

      {!cancelled && (
        <ol className="mt-4 grid grid-cols-5 gap-1" aria-label="Order progress">
          {STEPS.map((s, i) => {
            const done = i < step || (i === step && i === STEPS.length - 1);
            const current = i === step && !done;
            return (
              <li
                key={s.status}
                aria-current={current ? 'step' : undefined}
                className="flex flex-col items-center gap-1 text-center"
              >
                <span className="relative flex w-full items-center justify-center">
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute top-1/2 right-1/2 left-[-50%] h-0.5 -translate-y-1/2',
                        i <= step ? 'bg-(--t-primary)' : 'bg-(--t-line)',
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      'relative grid size-7 place-items-center rounded-full border-2 text-xs font-semibold',
                      done && 'border-(--t-primary) bg-(--t-primary) text-(--t-on-primary)',
                      current &&
                        'border-(--t-primary) bg-(--t-bg) text-(--t-primary-text) motion-safe:animate-pulse',
                      !done && !current && 'border-(--t-line) bg-(--t-bg) text-(--t-muted)',
                    )}
                  >
                    {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                  </span>
                </span>
                <span
                  className={cn(
                    'text-[11px] leading-tight @md:text-xs',
                    i <= step ? 'font-medium' : 'text-(--t-muted)',
                  )}
                >
                  {s.label}
                  <span className="sr-only">{done ? ' (done)' : current ? ' (now)' : ''}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <ul className="mt-4 space-y-1.5 border-t border-(--t-line) pt-3 text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="font-medium tabular-nums">{i.quantity} ×</span> {i.name}
              {i.note && <span className="block text-xs text-(--t-muted)">“{i.note}”</span>}
            </span>
            <span className="shrink-0 tabular-nums">{formatPrice(i.lineTotalPaise, currency)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between text-sm font-semibold">
        <span>Total (incl. GST)</span>
        <span className={cn('tabular-nums', cancelled && 'line-through')}>
          {formatPrice(order.totalPaise, currency)}
        </span>
      </p>
    </article>
  );
}

function Shell({
  children,
  subtitle,
  badge,
}: {
  children?: React.ReactNode;
  subtitle?: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-6 @3xl:py-10">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="font-(family-name:--t-font-heading) text-2xl font-bold">Your orders</h1>
          {subtitle && <p className="text-sm text-(--t-muted)">{subtitle}</p>}
        </div>
        {badge}
      </div>
      {children ?? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading your orders">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-(--t-card-radius) bg-(--t-surface) motion-reduce:animate-none"
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Empty({
  title,
  message,
  table,
}: {
  title: string;
  message: string;
  table: TableContext | null;
}) {
  return (
    <div className="rounded-(--t-card-radius) border border-dashed border-(--t-line) px-6 py-10 text-center">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-(--t-muted)">{message}</p>
      <Link href="/menu" className="t-btn btn-shine mt-5 h-10 px-4 text-sm">
        {table ? 'See the menu' : 'Browse the menu'}
      </Link>
    </div>
  );
}
