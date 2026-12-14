'use client';

import { orderPlaceLabel } from '@scanzaa/shared';
import type { ReactNode } from 'react';
import type { OrderDto } from '@scanzaa/shared';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/format';
import { ORDER_SOURCE_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from '../orderLabels';
import { Elapsed, ITEM_STATUS_LABEL } from './LiveBits';

/** One active order for the waiter and manager screens (light theme). `actions` go in the footer. */
export function OrderCard({
  order: o,
  now,
  actions,
  highlight,
  showWaiter = true,
}: {
  order: OrderDto;
  now: number;
  actions?: ReactNode;
  /** READY orders for this waiter: ring + tint. */
  highlight?: boolean;
  showWaiter?: boolean;
}) {
  return (
    <article
      aria-labelledby={`oc-${o.id}`}
      className={cn(
        'flex h-full flex-col rounded-2xl border bg-card p-4 shadow-card',
        highlight
          ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-300 dark:bg-emerald-500/15 dark:ring-emerald-500/40'
          : 'border-line',
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`oc-${o.id}`} className="text-lg leading-tight font-semibold">
            {orderPlaceLabel(o)}
            <span className="ml-2 text-sm font-medium text-muted">#{o.orderNumber}</span>
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            {ORDER_SOURCE_LABEL[o.source]}
            {showWaiter && ` · ${o.waiter ? o.waiter.name : 'Unassigned'}`}
            {o.customerName && ` · ${o.customerName}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone={ORDER_STATUS_TONE[o.status]} dot>
            {ORDER_STATUS_LABEL[o.status]}
          </Badge>
          <Elapsed since={o.createdAt} now={now} />
        </div>
      </header>
      {o.note && (
        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-sm text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
          “{o.note}”
        </p>
      )}
      <ul className="mt-3 flex-1 space-y-1 text-sm">
        {o.items.map((i) => (
          <li key={i.id} className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="font-semibold tabular-nums">{i.quantity}×</span> {i.name}
              {i.note && <span className="block text-xs text-muted">“{i.note}”</span>}
            </span>
            {(o.status === 'ACCEPTED' || o.status === 'PREPARING') && (
              <span
                className={cn(
                  'shrink-0 text-xs',
                  i.status === 'READY'
                    ? 'font-medium text-emerald-700 dark:text-emerald-300'
                    : 'text-muted',
                )}
              >
                {ITEM_STATUS_LABEL[i.status]}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between border-t border-line pt-2 text-sm">
        <span className="text-muted">Total</span>
        <span className="font-semibold tabular-nums">{formatPrice(o.totalPaise)}</span>
      </p>
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </article>
  );
}
