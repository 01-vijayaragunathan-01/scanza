'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, ReceiptText } from 'lucide-react';
import type { CallWaiterResult } from '@scanzaa/shared';
import { TenantButton } from '@/components/tenant/TenantButton';
import { ApiError, apiPost } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { useTable, type TableContext } from './store';

/** The API allows one call a minute per table; mirror it so people don't tap into an error. */
const CALL_COOLDOWN_MS = 60_000;

/** Header: "Table 4" chip and a link to this table's orders. Nothing while browsing without a QR. */
export function SiteHeaderActions({ slug }: { slug: string }) {
  const table = useTable(slug);
  if (!table) return null;
  return (
    <div className="flex shrink-0 items-center gap-2">
      {table.sessionId && (
        <Link
          href="/orders"
          className="inline-flex size-9 items-center justify-center rounded-full text-(--t-text) hover:bg-(--t-surface) focus-visible:outline-2 focus-visible:outline-(--t-primary)"
          aria-label="Your orders"
          title="Your orders"
        >
          <ReceiptText className="size-5" aria-hidden />
        </Link>
      )}
      <TableChip label={table.tableLabel} />
    </div>
  );
}

export function TableChip({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-8 items-center rounded-full bg-(--t-primary-soft) px-3 text-sm font-semibold text-(--t-primary-soft-text)',
        className,
      )}
    >
      {label}
    </span>
  );
}

/** "Call waiter" (rate-limited endpoint): a ping on the staff screens, no order. */
export function CallWaiterButton({
  table,
  className,
  size = 'lg',
}: {
  table: TableContext;
  className?: string;
  size?: 'md' | 'lg';
}) {
  const [busy, setBusy] = useState(false);
  const [coolUntil, setCoolUntil] = useState(0);
  const [, tick] = useState(0);
  const remaining = Math.max(0, Math.ceil((coolUntil - Date.now()) / 1000));

  useEffect(() => {
    if (coolUntil <= Date.now()) return;
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [coolUntil]);

  async function call() {
    setBusy(true);
    try {
      await apiPost<CallWaiterResult>(
        `/public/tables/${encodeURIComponent(table.qrToken)}/call-waiter`,
      );
      toast.success(`A waiter is on the way to ${table.tableLabel}`);
      setCoolUntil(Date.now() + CALL_COOLDOWN_MS);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        toast.info(err.message);
        setCoolUntil(Date.now() + CALL_COOLDOWN_MS);
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <TenantButton
      size={size}
      className={cn('gap-2', className)}
      onClick={call}
      disabled={busy || remaining > 0}
    >
      <BellRing className="size-5" aria-hidden />
      {busy ? 'Calling…' : remaining > 0 ? `Waiter called · ${remaining}s` : 'Call waiter'}
    </TenantButton>
  );
}
