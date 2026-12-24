'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import type { ListRequestsQuery, RequestQueueItemDto } from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonText } from '@/components/ui/Skeleton';
import { apiGet } from '@/lib/api';
import { formatRelative, plural } from '@/lib/format';
import { cn } from '@/lib/cn';
import { orderingChannelsLabel, requestStageMeta } from './labels';

type Stage = ListRequestsQuery['stage'];
const TABS: { id: Stage; label: string }[] = [
  { id: 'SUBMITTED', label: 'Waiting' },
  { id: 'IN_SETUP', label: 'In setup' },
  { id: 'LIVE', label: 'Live' },
  { id: 'ALL', label: 'All' },
];

/** The Scanzaa team's queue (SCANZAA.md Prompt 35): website requests sent by Sales Executives. */
export function RequestsQueue() {
  const [stage, setStage] = useState<Stage>('SUBMITTED');
  const list = useQuery({
    queryKey: ['platform', 'requests'],
    queryFn: () => apiGet<RequestQueueItemDto[]>('/platform/requests'),
    refetchInterval: 60_000,
  });
  const all = list.data ?? [];
  const shown = stage === 'ALL' ? all : all.filter((r) => r.stage === stage);
  const count = (s: Stage) => (s === 'ALL' ? all.length : all.filter((r) => r.stage === s).length);

  return (
    <>
      <PageHeader
        title="Website requests"
        description="What sales executives collected from new restaurants. Pick one up, then create its website."
      />
      <div role="tablist" aria-label="Stage" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={stage === t.id}
            onClick={() => setStage(t.id)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
              stage === t.id
                ? 'border-ink bg-ink text-background'
                : 'border-line bg-card text-ink hover:bg-ink/5',
            )}
          >
            {t.label}
            {list.data && <span className="ml-1.5 opacity-70">{count(t.id)}</span>}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-line bg-card shadow-card">
        {list.isPending ? (
          <div className="p-5">
            <SkeletonText lines={6} />
          </div>
        ) : list.isError ? (
          <EmptyState
            title="Couldn’t load the requests"
            action={
              <Button variant="outline" onClick={() => void list.refetch()}>
                Try again
              </Button>
            }
          />
        ) : shown.length === 0 ? (
          <EmptyState
            title={stage === 'SUBMITTED' ? 'Nothing waiting' : 'No requests here'}
            description="When a sales executive sends a website request, it shows up here."
          />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((r) => (
              <li key={r.leadId}>
                <Link
                  href={`/dashboard/leads/${r.leadId}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-ink/[0.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{r.lead.restaurantName}</span>
                      <Badge tone={requestStageMeta[r.stage].tone} dot>
                        {requestStageMeta[r.stage].label}
                      </Badge>
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      {[
                        r.brief.cuisine,
                        r.lead.city,
                        orderingChannelsLabel({
                          qrOrdering: r.brief.ordering.qr,
                          waiterOrdering: r.brief.ordering.waiter,
                          kioskOrdering: r.brief.ordering.kiosk,
                        }),
                        r.brief.tables ? plural(r.brief.tables, 'table') : null,
                        r.brief.files.length ? plural(r.brief.files.length, 'file') : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      From {r.salesExecutive.name}
                      {r.submittedAt ? ` · sent ${formatRelative(r.submittedAt)}` : ''}
                      {r.pickedUpBy ? ` · ${r.pickedUpBy.name} is on it` : ''}
                    </p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
