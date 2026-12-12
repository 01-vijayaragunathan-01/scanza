'use client';

import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { StaffMemberDto, StaffStatsDto, StatsRange } from '@scanzaa/shared';
import { Avatar } from '@/components/ui/Avatar';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiGet } from '@/lib/api';
import { formatNumber, formatPrice } from '@/lib/format';
import { RANGE_LABEL, RangePicker } from '../RangePicker';

/** One card per active waiter, from GET /staff/:memberId/stats (SCANZAA.md Prompt 17). */
export function WaiterPerformance({
  restaurantId,
  waiters,
}: {
  restaurantId: string;
  waiters: StaffMemberDto[];
}) {
  const [range, setRange] = useState<StatsRange>('today');
  const stats = useQueries({
    queries: waiters.map((w) => ({
      queryKey: ['r', restaurantId, 'staff', w.id, 'stats', range],
      queryFn: () =>
        apiGet<StaffStatsDto>(`/restaurants/${restaurantId}/staff/${w.id}/stats`, {
          params: { range },
        }),
      refetchInterval: 60_000,
    })),
  });

  return (
    <section aria-labelledby="perf-title" className="mt-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="perf-title" className="font-heading text-lg font-semibold">
            Waiter performance
          </h2>
          <p className="text-sm text-muted">
            Orders they took and served · {RANGE_LABEL[range].toLowerCase()}
          </p>
        </div>
        <RangePicker value={range} onChange={setRange} label="Performance period" />
      </div>
      {waiters.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-muted">
          No active waiters yet. Add one to see how their shifts go.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {waiters.map((w, i) => {
            const s = stats[i]?.data;
            const failed = stats[i]?.isError;
            return (
              <li key={w.id} className="rounded-2xl border border-line bg-white p-4 shadow-card">
                <div className="mb-3 flex items-center gap-3">
                  <Avatar name={w.name} size="sm" />
                  <p className="min-w-0 truncate font-medium">{w.name}</p>
                </div>
                {failed ? (
                  <p className="text-sm text-danger">Couldn’t load the numbers.</p>
                ) : (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Metric label="Orders taken" value={s && formatNumber(s.ordersTaken)} />
                    <Metric label="Order value" value={s && formatPrice(s.takenValuePaise)} />
                    <Metric label="Served" value={s && formatNumber(s.ordersServed)} />
                    <Metric
                      label="Avg. time to serve"
                      value={s && (s.avgServeMinutes === null ? '—' : `${s.avgServeMinutes} min`)}
                    />
                  </dl>
                )}
                {s && s.ordersCancelled > 0 && (
                  <p className="mt-3 text-xs text-muted">
                    {s.ordersCancelled} of their orders were cancelled.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string | undefined | false }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-heading text-xl font-semibold tabular-nums">
        {value === undefined || value === false ? <Skeleton className="mt-1 h-6 w-14" /> : value}
      </dd>
    </div>
  );
}
