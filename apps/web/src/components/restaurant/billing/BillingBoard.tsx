'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, FileBarChart, Plus, Receipt, Search, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  filterByPlaceLabel,
  ORDER_TYPE_LABEL,
  PAYMENT_MODE_LABEL,
  type BillListItemDto,
  type BillListSummaryDto,
  type BillStatus,
  type WaitingBillItemDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs } from '@/components/ui/Tabs';
import { apiGet, apiGetPage, apiPost, getErrorMessage } from '@/lib/api';
import { useDebouncedValue } from '@/lib/hooks';
import { formatDateTime, formatPrice, formatRelative, plural, todayIst } from '@/lib/format';
import { useSocketConnected, useSocketEvent, useSocketRoom } from '@/lib/socket';
import { toast } from '@/lib/toast';
import { billsKey } from './keys';

const STATUS: Record<BillStatus, { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Not paid yet', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'success' },
  VOID: { label: 'Voided', tone: 'danger' },
};

/** /r/[restaurantId]/billing — what is waiting to be billed, and every bill (SCANZAA.md Prompt 24). */
export function BillingBoard({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  // Live: tables fill up, orders get served, other cashiers bill: the lists follow.
  useSocketRoom('join:restaurant', { restaurantId });
  const connected = useSocketConnected();
  const refresh = () => void qc.invalidateQueries({ queryKey: billsKey(restaurantId) });
  useSocketEvent('order:created', refresh);
  useSocketEvent('order:updated', refresh);
  useSocketEvent('bill:updated', refresh);

  return (
    <>
      <PageHeader
        title="Billing"
        description="Bill a table or an order, print the bill, then record how the guest paid."
        actions={
          <>
            <Button asChild>
              <Link href={`/r/${restaurantId}/billing/new`}>
                <Plus aria-hidden /> Quick bill
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/r/${restaurantId}/billing/report`}>
                <FileBarChart aria-hidden /> Day-end report
              </Link>
            </Button>
            <span
              className={`text-xs ${connected ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted'}`}
            >
              {connected ? '● Live' : 'Reconnecting…'}
            </span>
          </>
        }
      />
      <Tabs
        label="Billing"
        items={[
          { id: 'waiting', label: 'To bill', content: <Waiting restaurantId={restaurantId} /> },
          { id: 'bills', label: 'Bills', content: <Bills restaurantId={restaurantId} /> },
        ]}
      />
    </>
  );
}

function Waiting({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const [findText, setFindText] = useState('');
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: [...billsKey(restaurantId), 'waiting'],
    queryFn: () => apiGet<WaitingBillItemDto[]>(`/restaurants/${restaurantId}/bills/waiting`),
    refetchInterval: 60_000,
  });
  const open = useMutation({
    mutationFn: (item: WaitingBillItemDto) =>
      apiPost<{ id: string }>(`/restaurants/${restaurantId}/bills`, {
        ...(item.sessionId ? { sessionId: item.sessionId } : { orderId: item.orderId }),
      }),
    onSuccess: (bill) => {
      void qc.invalidateQueries({ queryKey: billsKey(restaurantId) });
      router.push(`/r/${restaurantId}/billing/${bill.id}`);
    },
    onError: (err) => toast.error(err),
  });

  if (query.isPending) {
    return (
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <EmptyState
        title="Couldn’t load what’s waiting"
        description={getErrorMessage(query.error)}
        action={
          <Button variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  if (query.data.length === 0) {
    return (
      <EmptyState
        icon={<Receipt />}
        title="Nothing to bill right now"
        description="Tables with orders and kiosk or counter orders show up here as they come in."
      />
    );
  }
  const shown = filterByPlaceLabel(query.data, findText);
  return (
    <>
      <div className="mt-6 max-w-md">
        <Input
          label="Find by order number"
          type="search"
          inputMode="search"
          placeholder="Type the guest’s number, e.g. 14 or T4"
          leading={<Search className="size-4" aria-hidden />}
          value={findText}
          onChange={(e) => setFindText(e.target.value)}
          onKeyDown={(e) => {
            // One match: Enter creates (or opens) its bill, so a number said at the counter is two keystrokes.
            if (e.key === 'Enter' && shown.length === 1 && findText.trim() && !open.isPending) {
              e.preventDefault();
              open.mutate(shown[0]!);
            }
          }}
          hint={
            findText.trim() && shown.length === 1
              ? 'One match: press Enter to open its bill.'
              : undefined
          }
        />
      </div>
      {shown.length === 0 && (
        <div role="status" className="mt-8 text-center text-muted">
          Nothing waiting matches “{findText.trim()}”. Check the number, or look in the{' '}
          <strong className="font-semibold text-ink">Bills</strong> tab if it was already billed.
        </div>
      )}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((w) => {
          const busy = open.isPending && open.variables?.key === w.key;
          return (
            <li
              key={w.key}
              className="flex flex-col rounded-2xl border border-line bg-card p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-heading text-3xl text-ink">{w.placeLabel}</h3>
                  <p className="mt-0.5 text-sm text-muted">
                    {ORDER_TYPE_LABEL[w.orderType]}
                    {w.orderCount > 0 && ` · ${plural(w.orderCount, 'order')}`} ·{' '}
                    {plural(w.itemCount, 'item')}
                  </p>
                </div>
                {w.bill ? (
                  <Badge tone="warning">Billed · {w.bill.number.split('/').pop()}</Badge>
                ) : w.inProgressCount > 0 ? (
                  <Badge tone="info">{w.inProgressCount} in progress</Badge>
                ) : (
                  <Badge tone="success">Ready to bill</Badge>
                )}
              </div>
              <p className="mt-4 font-heading text-4xl tabular-nums text-ink">
                {formatPrice(w.estimatedTotalPaise)}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                <Clock className="size-3.5" aria-hidden /> since {formatRelative(w.openedAt)}
              </p>
              <Button
                className="mt-5"
                variant={w.bill ? 'outline' : 'primary'}
                loading={busy}
                onClick={() => open.mutate(w)}
              >
                <UtensilsCrossed aria-hidden /> {w.bill ? 'Open bill' : 'Create bill'}
              </Button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Bills({ restaurantId }: { restaurantId: string }) {
  const [date, setDate] = useState(todayIst());
  const [status, setStatus] = useState<'' | BillStatus>('');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchText.trim());
  const params = {
    page,
    limit: 25,
    ...(date ? { date } : {}),
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
  };
  const query = useQuery({
    queryKey: [...billsKey(restaurantId), 'list', params],
    queryFn: async () => {
      const res = await apiGetPage<BillListItemDto>(`/restaurants/${restaurantId}/bills`, {
        params,
      });
      return {
        items: res.data,
        meta: res.meta,
        summary: (res.meta as unknown as { summary: BillListSummaryDto }).summary,
      };
    },
    placeholderData: keepPreviousData,
  });
  const summary = query.data?.summary;

  return (
    <div className="mt-6 space-y-5">
      <div className="grid gap-3 sm:grid-cols-[10rem_11rem_1fr]">
        <Input
          label="Day"
          type="date"
          value={date}
          max={todayIst()}
          onChange={(e) => {
            setDate(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as '' | BillStatus);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any status' },
            { value: 'OPEN', label: 'Not paid yet' },
            { value: 'PAID', label: 'Paid' },
            { value: 'VOID', label: 'Voided' },
          ]}
        />
        <Input
          label="Search"
          placeholder="Bill number or table, e.g. 127 or T4"
          leading={<Search className="size-4" aria-hidden />}
          value={searchText}
          onChange={(e) => {
            setSearchText(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {summary && (
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="rounded-2xl border border-line bg-card p-4">
            <dt className="text-xs text-muted">Paid{date === todayIst() ? ' today' : ''}</dt>
            <dd className="font-heading text-3xl tabular-nums text-ink">
              {formatPrice(summary.paidPaise)}
            </dd>
            <dd className="text-xs text-muted">{plural(summary.paidCount, 'bill')}</dd>
          </div>
          <div className="rounded-2xl border border-line bg-card p-4">
            <dt className="text-xs text-muted">Not paid yet</dt>
            <dd className="font-heading text-3xl tabular-nums text-ink">{summary.openCount}</dd>
            <dd className="text-xs text-muted">{plural(summary.openCount, 'open bill')}</dd>
          </div>
        </dl>
      )}

      {query.isPending ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : query.isError ? (
        <EmptyState title="Couldn’t load bills" description={getErrorMessage(query.error)} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={<Receipt />}
          title="No bills found"
          description="Try another day or clear the filters."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <ul className="divide-y divide-line">
            {query.data.items.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/r/${restaurantId}/billing/${b.id}`}
                  className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-ink/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">
                      {b.placeLabel}{' '}
                      <span className="text-sm font-normal text-muted">
                        · {ORDER_TYPE_LABEL[b.orderType]}
                      </span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {b.number} · {formatDateTime(b.createdAt)}
                    </p>
                  </div>
                  {b.paymentMode && (
                    <span className="hidden text-sm text-muted sm:block">
                      {PAYMENT_MODE_LABEL[b.paymentMode]}
                    </span>
                  )}
                  <Badge tone={STATUS[b.status].tone}>{STATUS[b.status].label}</Badge>
                  <span className="w-24 text-right font-medium tabular-nums text-ink">
                    {formatPrice(b.totalPaise)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {query.data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-muted">
                Page {page} of {query.data.meta.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= query.data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
