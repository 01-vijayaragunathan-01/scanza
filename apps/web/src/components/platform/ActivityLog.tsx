'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, RotateCcw } from 'lucide-react';
import {
  activitySubject,
  type ActivityDto,
  type ActivityEventDto,
  type RestaurantSummaryDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { apiGetPage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative, istDayBound, todayIst } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { PLATFORM_ROLE_LABEL, RESTAURANT_ROLE_LABEL } from '@/lib/session';
import { useSocketConnected, useSocketEvent } from '@/lib/socket';
import { ActivityDetails } from './ActivityDetails';
import { ACTION_GROUPS, actionLabel } from './labels';

const PAGE_SIZE = 25;
const activityKey = ['platform', 'activity', 'log'] as const;

const ROLE_LABEL = { ...PLATFORM_ROLE_LABEL, ...RESTAURANT_ROLE_LABEL };
const roleLabel = (a: ActivityDto) => (a.actorRole ? ROLE_LABEL[a.actorRole] : 'Restaurant staff');
/** null = no restaurant involved; a permanently deleted one has no name left. */
const restaurantLabel = (a: ActivityDto) =>
  a.restaurantId ? (a.restaurantName ?? 'Deleted restaurant') : null;

type Filters = {
  who: string;
  role: string;
  action: string;
  restaurantId: string;
  from: string;
  to: string;
};
const noFilters: Filters = { who: '', role: '', action: '', restaurantId: '', from: '', to: '' };

/**
 * /dashboard/activity (SCANZAA.md Prompt 15). Super Admins see everyone's actions live (activity:new);
 * Admins see their own (the API scopes it).
 */
export function ActivityLog() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isSuper = user?.platformRole === 'SUPER_ADMIN';
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [open, setOpen] = useState<ActivityDto | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(0);

  const who = useDebouncedValue(filters.who.trim());
  const params = {
    page,
    limit: PAGE_SIZE,
    ...(who ? { who } : {}),
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.restaurantId ? { restaurantId: filters.restaurantId } : {}),
    ...(filters.from ? { from: istDayBound(filters.from, 'start') } : {}),
    ...(filters.to ? { to: istDayBound(filters.to, 'end') } : {}),
  };
  const list = useQuery({
    queryKey: [...activityKey, params],
    queryFn: () => apiGetPage<ActivityDto>('/platform/activity', { params }),
    placeholderData: keepPreviousData,
  });

  const restaurants = useQuery({
    queryKey: ['restaurants', 'all-for-filter'],
    queryFn: () => apiGetPage<RestaurantSummaryDto>('/restaurants', { params: { limit: 100 } }),
    staleTime: 5 * 60_000,
  });
  // Live: new rows appear at once on the unfiltered first page; otherwise offer a refresh.
  const live = useSocketConnected(isSuper);
  const filtered = Object.values(filters).some(Boolean);
  useSocketEvent('activity:new', (e: ActivityEventDto) => {
    if (page === 1 && !filtered) {
      setFresh((s) => new Set(s).add(e.id));
      void qc.invalidateQueries({ queryKey: activityKey });
    } else {
      setPending((n) => n + 1);
    }
  });

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
    setPending(0);
  };

  const columns: DataTableColumn<ActivityDto>[] = [
    {
      id: 'when',
      header: 'When',
      cell: (a) => (
        <time
          dateTime={a.createdAt}
          title={formatDateTime(a.createdAt)}
          className="whitespace-nowrap text-sm text-ink/80"
        >
          {formatRelative(a.createdAt)}
        </time>
      ),
    },
    {
      id: 'who',
      header: 'Who',
      cell: (a) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{a.actor.name}</p>
          <p className="truncate text-xs text-muted">{roleLabel(a)}</p>
        </div>
      ),
    },
    {
      id: 'what',
      header: 'What',
      cell: (a) => (
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm text-ink">
            {actionLabel(a.action)}
            {fresh.has(a.id) && <Badge tone="brand">New</Badge>}
          </p>
          <p className="max-w-64 truncate text-xs text-muted">{activitySubject(a.meta)}</p>
        </div>
      ),
    },
    {
      id: 'restaurant',
      header: 'Restaurant',
      hideOnMobile: true,
      cell: (a) => <span className="text-sm text-ink/80">{restaurantLabel(a) ?? '—'}</span>,
    },
    {
      id: 'details',
      header: <span className="sr-only">Details</span>,
      align: 'right',
      cell: (a) => (
        <Button variant="ghost" size="sm" leftIcon={<Eye />} onClick={() => setOpen(a)}>
          Details
        </Button>
      ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Activity log"
          description={
            isSuper
              ? 'Everything the Scanzaa team and restaurant staff did, newest first.'
              : 'Your own actions, newest first. Super Admins see everyone’s.'
          }
        />
        {isSuper && (
          <p className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
            <span
              className={cn('size-2 rounded-full', live ? 'bg-green-600' : 'bg-ink/15')}
              aria-hidden
            />
            {live ? 'Live' : 'Connecting…'}
          </p>
        )}
      </div>

      <fieldset className="mb-4 grid gap-3 rounded-2xl border border-line bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="sr-only">Filters</legend>
        {isSuper && (
          <>
            <Input
              label="Who"
              type="search"
              placeholder="Name or email"
              value={filters.who}
              onChange={(e) => setFilter('who', e.target.value)}
            />
            <Select
              label="Role"
              value={filters.role}
              onChange={(e) => setFilter('role', e.target.value)}
              options={[
                { value: '', label: 'Any role' },
                ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })),
              ]}
            />
          </>
        )}
        <Select
          label="What"
          value={filters.action}
          onChange={(e) => setFilter('action', e.target.value)}
          options={[{ value: '', label: 'All actions' }, ...ACTION_GROUPS]}
        />
        <Select
          label="Restaurant"
          value={filters.restaurantId}
          onChange={(e) => setFilter('restaurantId', e.target.value)}
          options={[
            { value: '', label: 'All restaurants' },
            ...(restaurants.data?.data ?? []).map((r) => ({ value: r.id, label: r.name })),
          ]}
        />
        <Input
          label="From"
          type="date"
          max={filters.to || todayIst()}
          value={filters.from}
          onChange={(e) => setFilter('from', e.target.value)}
        />
        <Input
          label="To"
          type="date"
          min={filters.from || undefined}
          max={todayIst()}
          value={filters.to}
          onChange={(e) => setFilter('to', e.target.value)}
        />
        <div className="flex items-end">
          <Button
            variant="ghost"
            leftIcon={<RotateCcw />}
            disabled={!filtered}
            onClick={() => {
              setFilters(noFilters);
              setPage(1);
              setPending(0);
            }}
          >
            Clear
          </Button>
        </div>
      </fieldset>

      {pending > 0 && (
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200"
          role="status"
        >
          {pending === 1 ? '1 new action' : `${pending} new actions`} since you loaded this page.
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPending(0);
              void qc.invalidateQueries({ queryKey: activityKey });
            }}
          >
            Refresh
          </Button>
        </div>
      )}

      <DataTable
        caption="Activity"
        data={list.data?.data ?? []}
        columns={columns}
        getRowId={(a) => a.id}
        loading={list.isPending}
        empty={
          list.isError
            ? 'Couldn’t load the activity log. Try again.'
            : 'No activity matches these filters.'
        }
        pagination={
          list.data
            ? { page, pageSize: PAGE_SIZE, total: list.data.meta.total, onPageChange: setPage }
            : undefined
        }
      />

      <Drawer
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? actionLabel(open.action) : ''}
        description={open ? formatDateTime(open.createdAt) : undefined}
      >
        {open && (
          <div className="flex flex-col gap-5">
            <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted">Who</dt>
              <dd className="text-ink">
                {open.actor.name}{' '}
                <span className="text-muted">
                  · {roleLabel(open)} · {open.actor.email}
                </span>
              </dd>
              <dt className="text-muted">Action</dt>
              <dd className="font-mono text-xs text-ink">{open.action}</dd>
              <dt className="text-muted">Record</dt>
              <dd className="break-all text-ink">
                {open.entityType}
                {open.entityId && (
                  <span className="font-mono text-xs text-muted"> · {open.entityId}</span>
                )}
              </dd>
              {open.restaurantId && (
                <>
                  <dt className="text-muted">Restaurant</dt>
                  <dd className="text-ink">{restaurantLabel(open)}</dd>
                </>
              )}
              {open.ip && (
                <>
                  <dt className="text-muted">IP address</dt>
                  <dd className="font-mono text-xs text-ink">{open.ip}</dd>
                </>
              )}
            </dl>
            <ActivityDetails meta={open.meta} />
          </div>
        )}
      </Drawer>
    </>
  );
}
