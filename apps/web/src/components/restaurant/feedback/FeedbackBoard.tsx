'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageSquareText, Star } from 'lucide-react';
import { FEEDBACK_AREA_LABEL, type FeedbackDto, type FeedbackSummaryDto } from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { api, getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime, todayIst } from '@/lib/format';

const PAGE = 20;
const daysBefore = (ymd: string, n: number) =>
  new Date(new Date(`${ymd}T00:00:00Z`).getTime() - n * 86_400_000).toISOString().slice(0, 10);

type Page = {
  items: FeedbackDto[];
  total: number;
  summary: FeedbackSummaryDto;
};

/** /r/[restaurantId]/feedback — what guests said (SCANZAA.md Prompt 32). Owner, Manager, platform admins. */
export function FeedbackBoard({ restaurantId }: { restaurantId: string }) {
  const today = todayIst();
  const [from, setFrom] = useState(daysBefore(today, 29));
  const [to, setTo] = useState(today);
  const [stars, setStars] = useState('');
  const [withComment, setWithComment] = useState(false);
  const [page, setPage] = useState(1);
  const params = {
    page,
    limit: PAGE,
    from,
    to,
    ...(stars ? { stars } : {}),
    ...(withComment ? { withComment: 'true' } : {}),
  };
  const q = useQuery({
    queryKey: ['r', restaurantId, 'feedback', params],
    queryFn: async (): Promise<Page> => {
      const body = (
        await api.get<{
          data: FeedbackDto[];
          meta: { total: number; summary: FeedbackSummaryDto };
        }>(`/restaurants/${restaurantId}/feedback`, { params })
      ).data;
      return { items: body.data, total: body.meta.total, summary: body.meta.summary };
    },
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };
  const s = q.data?.summary;

  return (
    <>
      <PageHeader
        title="Feedback"
        description="What guests said, anonymously, from the website’s feedback page."
      />
      <div className="mb-6 grid gap-3 rounded-2xl border border-line bg-card p-4 sm:grid-cols-2 lg:grid-cols-[10rem_10rem_12rem_auto]">
        <Input
          label="From"
          type="date"
          max={to}
          value={from}
          onChange={(e) => reset(setFrom)(e.target.value)}
        />
        <Input
          label="To"
          type="date"
          min={from}
          max={today}
          value={to}
          onChange={(e) => reset(setTo)(e.target.value)}
        />
        <Select
          label="Rating"
          value={stars}
          onChange={(e) => reset(setStars)(e.target.value)}
          options={[
            { value: '', label: 'All ratings' },
            ...[5, 4, 3, 2, 1].map((n) => ({
              value: String(n),
              label: `${n} ${n === 1 ? 'star' : 'stars'}`,
            })),
          ]}
        />
        <div className="flex items-end pb-2">
          <Switch
            checked={withComment}
            onCheckedChange={reset(setWithComment)}
            label="With a comment only"
          />
        </div>
      </div>

      {q.isPending ? (
        <Skeleton className="h-64" />
      ) : q.isError ? (
        <EmptyState
          title="We couldn’t load the feedback"
          description={getErrorMessage(q.error)}
          action={<Button onClick={() => void q.refetch()}>Try again</Button>}
        />
      ) : !s || s.count === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="size-6" aria-hidden />}
          title="No feedback in these days"
          description="Guests can leave feedback from the restaurant’s website (the Feedback link)."
        />
      ) : (
        <>
          <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Overall"
              value={s.overall}
              note={`${s.count} ${s.count === 1 ? 'review' : 'reviews'}`}
            />
            {(['food', 'service', 'cleanliness'] as const).map((a) => (
              <Kpi key={a} label={FEEDBACK_AREA_LABEL[a]} value={s[a]} />
            ))}
          </dl>
          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <Panel title="Star ratings">
              <ul className="space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = s.distribution[n - 1] ?? 0;
                  return (
                    <li key={n} className="flex items-center gap-2 text-sm">
                      <span className="w-10 tabular-nums text-muted">{n} ★</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink/10">
                        <span
                          className={cn(
                            'block h-full rounded-full',
                            n >= 4 ? 'bg-brand-600' : n === 3 ? 'bg-amber-500' : 'bg-red-500',
                          )}
                          style={{ width: `${(c / s.count) * 100}%` }}
                        />
                      </span>
                      <span className="w-8 text-right tabular-nums text-ink">{c}</span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
            <Panel title="Liked most">
              <Counts rows={s.liked} empty="Nothing picked yet." tone="success" />
            </Panel>
            <Panel title="To improve">
              <Counts rows={s.improve} empty="Nothing picked yet." tone="warning" />
            </Panel>
          </div>
          {s.trend.length > 1 && (
            <Panel title="By day" className="mb-6">
              <ol
                className="flex h-28 items-end gap-1 overflow-x-auto"
                aria-label="Average rating by day"
              >
                {s.trend.map((d) => (
                  <li
                    key={d.date}
                    title={`${d.date}: ${d.average} ★ from ${d.count}`}
                    className="flex min-w-5 flex-1 flex-col items-center justify-end gap-1"
                  >
                    <span
                      className={cn(
                        'w-full rounded-t',
                        d.average >= 4
                          ? 'bg-brand-600'
                          : d.average >= 3
                            ? 'bg-amber-500'
                            : 'bg-red-500',
                      )}
                      style={{ height: `${(d.average / 5) * 100}%` }}
                    />
                    <span className="sr-only">
                      {d.date}: {d.average} stars from {d.count}
                    </span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          <h2 className="mb-3 font-heading text-2xl text-ink">
            What they said <span className="text-base text-muted">({q.data.total})</span>
          </h2>
          {q.data.items.length === 0 ? (
            <p className="rounded-xl border border-line bg-card p-6 text-center text-sm text-muted">
              No feedback matches these filters.
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {q.data.items.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <StarRow value={f.overall} />
                    <span className="text-xs text-muted">
                      {formatDateTime(f.createdAt)}
                      {f.tableLabel ? ` · ${f.tableLabel}` : ''}
                    </span>
                  </div>
                  {f.comment && (
                    <p className="text-sm whitespace-pre-line text-ink">“{f.comment}”</p>
                  )}
                  {(f.food || f.service || f.cleanliness) && (
                    <p className="text-xs text-muted">
                      {(['food', 'service', 'cleanliness'] as const)
                        .filter((a) => f[a])
                        .map((a) => `${FEEDBACK_AREA_LABEL[a]} ${f[a]}★`)
                        .join(' · ')}
                    </p>
                  )}
                  {(f.liked.length > 0 || f.improve.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {f.liked.map((l) => (
                        <Badge key={l} tone="success">
                          {l}
                        </Badge>
                      ))}
                      {f.improve.map((l) => (
                        <Badge key={l} tone="warning">
                          {l}
                        </Badge>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Pagination
            className="mt-4"
            page={page}
            pageSize={PAGE}
            total={q.data.total}
            onPageChange={setPage}
          />
        </>
      )}
    </>
  );
}

function Kpi({ label, value, note }: { label: string; value: number | null; note?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-1 font-heading text-3xl text-ink">
        {value ?? '—'}
        {value != null && (
          <Star className="size-5 fill-amber-400 text-amber-500" aria-label="stars" />
        )}
      </dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}

function Panel({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-2xl border border-line bg-card p-4', className)}>
      <h2 className="mb-3 font-heading text-xl text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Counts({
  rows,
  empty,
  tone,
}: {
  rows: { label: string; count: number }[];
  empty: string;
  tone: 'success' | 'warning';
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {rows.map((r) => (
        <li key={r.label}>
          <Badge tone={tone}>
            {r.label} · {r.count}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function StarRow({ value }: { value: number }) {
  return (
    <span className="flex" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn('size-4', n <= value ? 'fill-amber-400 text-amber-500' : 'text-ink/20')}
        />
      ))}
    </span>
  );
}
