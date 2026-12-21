'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, LayoutDashboard } from 'lucide-react';
import {
  viewToOrder,
  type DishInsightDto,
  type InsightsRange,
  type RestaurantInsightDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Input';
import { api, getErrorMessage } from '@/lib/api';
import { formatNumber, formatPrice, todayIst } from '@/lib/format';

const daysBefore = (ymd: string, n: number) =>
  new Date(new Date(`${ymd}T00:00:00Z`).getTime() - n * 86_400_000).toISOString().slice(0, 10);

function useRange() {
  const today = todayIst();
  const [from, setFrom] = useState(daysBefore(today, 29));
  const [to, setTo] = useState(today);
  const picker = (
    <div className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4">
      <Input
        label="From"
        type="date"
        max={to}
        value={from}
        onChange={(e) => setFrom(e.target.value)}
      />
      <Input
        label="To"
        type="date"
        min={from}
        max={today}
        value={to}
        onChange={(e) => setTo(e.target.value)}
      />
      <p className="pb-2 text-sm text-muted">
        Views = guests opening a dish on the website (anonymous). Orders leave out cancelled ones.
      </p>
    </div>
  );
  return { from, to, picker };
}

const conversion = (c: { views: number; orders: number }) => {
  const p = viewToOrder(c);
  return p == null ? '—' : `${p}%`;
};

/** Counts every table shows: views, orders, units, revenue, views → orders. */
function countColumns<
  T extends { views: number; orders: number; quantity: number; revenuePaise: number },
>(): DataTableColumn<T>[] {
  return [
    {
      id: 'views',
      header: 'Views',
      align: 'right',
      sortValue: (r) => r.views,
      cell: (r) => formatNumber(r.views),
    },
    {
      id: 'orders',
      header: 'Orders',
      align: 'right',
      sortValue: (r) => r.orders,
      cell: (r) => formatNumber(r.orders),
    },
    {
      id: 'quantity',
      header: 'Sold',
      align: 'right',
      hideOnMobile: true,
      sortValue: (r) => r.quantity,
      cell: (r) => formatNumber(r.quantity),
    },
    {
      id: 'revenue',
      header: 'Revenue',
      align: 'right',
      hideOnMobile: true,
      sortValue: (r) => r.revenuePaise,
      cell: (r) => formatPrice(r.revenuePaise),
    },
    {
      id: 'conversion',
      header: 'Views → orders',
      align: 'right',
      sortValue: (r) => viewToOrder(r) ?? -1,
      cell: (r) => conversion(r),
    },
  ];
}

/** /dashboard/insights — every restaurant's dish views and orders (Super Admin only, SCANZAA.md Prompt 33). */
export function RestaurantInsights() {
  const { from, to, picker } = useRange();
  const q = useQuery({
    queryKey: ['platform', 'insights', from, to],
    queryFn: async () =>
      (
        await api.get<{ data: RestaurantInsightDto[]; meta: { range: InsightsRange } }>(
          '/platform/insights',
          {
            params: { from, to },
          },
        )
      ).data,
  });
  const rows = q.data?.data ?? [];
  const totals = rows.reduce(
    (t, r) => ({
      views: t.views + r.views,
      orders: t.orders + r.orders,
      revenue: t.revenue + r.revenuePaise,
    }),
    { views: 0, orders: 0, revenue: 0 },
  );
  const columns: DataTableColumn<RestaurantInsightDto>[] = [
    {
      id: 'name',
      header: 'Restaurant',
      sortValue: (r) => r.name.toLowerCase(),
      cell: (r) => (
        <div className="min-w-0">
          <Link
            href={`/dashboard/insights/${r.restaurantId}`}
            className="font-medium text-brand-800 hover:underline dark:text-brand-300"
          >
            {r.name}
          </Link>
          {r.status !== 'ACTIVE' && (
            <Badge tone="neutral" className="ml-2">
              {r.status === 'DRAFT' ? 'Draft' : 'Suspended'}
            </Badge>
          )}
        </div>
      ),
    },
    ...countColumns<RestaurantInsightDto>(),
    {
      id: 'open',
      header: <span className="sr-only">Open</span>,
      align: 'right',
      cell: (r) => (
        <a
          href={r.siteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-brand-800 hover:underline dark:text-brand-300"
        >
          Website <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Insights"
        description="Which dishes guests look at and order, in every restaurant. Only you see this."
      />
      {picker}
      <dl className="mb-4 grid grid-cols-3 gap-3">
        <Total label="Dish views" value={formatNumber(totals.views)} />
        <Total label="Orders" value={formatNumber(totals.orders)} />
        <Total label="Order value" value={formatPrice(totals.revenue)} />
      </dl>
      <DataTable
        caption="Restaurants"
        data={rows}
        columns={columns}
        getRowId={(r) => r.restaurantId}
        loading={q.isPending}
        empty={q.isError ? getErrorMessage(q.error) : 'No restaurants yet.'}
      />
    </>
  );
}

/** /dashboard/insights/[restaurantId] — per dish. */
export function DishInsights({ restaurantId }: { restaurantId: string }) {
  const { from, to, picker } = useRange();
  const q = useQuery({
    queryKey: ['platform', 'insights', restaurantId, from, to],
    queryFn: async () =>
      (
        await api.get<{
          data: DishInsightDto[];
          meta: { range: InsightsRange; restaurant: { id: string; name: string; siteUrl: string } };
        }>(`/platform/insights/${restaurantId}`, { params: { from, to } })
      ).data,
  });
  const r = q.data?.meta.restaurant;
  const columns: DataTableColumn<DishInsightDto>[] = [
    {
      id: 'name',
      header: 'Dish',
      sortValue: (d) => d.name.toLowerCase(),
      cell: (d) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">
            {d.name}
            {d.deleted ? (
              <Badge tone="neutral" className="ml-2">
                Deleted
              </Badge>
            ) : !d.isAvailable ? (
              <Badge tone="warning" className="ml-2">
                Sold out
              </Badge>
            ) : null}
          </p>
          {d.category && <p className="text-xs text-muted">{d.category}</p>}
        </div>
      ),
    },
    ...countColumns<DishInsightDto>(),
  ];
  return (
    <>
      <Link
        href="/dashboard/insights"
        className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> All restaurants
      </Link>
      <PageHeader
        title={r ? r.name : 'Insights'}
        description="Views and orders for each dish. Sort by a column to find favourites and dishes people look at but don't order."
        actions={
          r ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                leftIcon={<ExternalLink />}
                onClick={() => window.open(r.siteUrl, '_blank', 'noopener')}
              >
                Open website
              </Button>
              <Button asChild variant="outline" leftIcon={<LayoutDashboard />}>
                <Link href={`/r/${restaurantId}`}>Restaurant dashboard</Link>
              </Button>
            </div>
          ) : undefined
        }
      />
      {picker}
      <DataTable
        caption="Dishes"
        data={q.data?.data ?? []}
        columns={columns}
        getRowId={(d) => d.dishId}
        loading={q.isPending}
        empty={q.isError ? getErrorMessage(q.error) : 'No dishes yet.'}
      />
    </>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-heading text-2xl text-ink tabular-nums sm:text-3xl">{value}</dd>
    </div>
  );
}
