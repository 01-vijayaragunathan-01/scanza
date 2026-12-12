'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ClipboardList, Store, Target, UsersRound } from 'lucide-react';
import { Permission, type ActivityDto, type PlatformOverviewDto } from '@scanzaa/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonText } from '@/components/ui/Skeleton';
import { apiGet, apiGetPage } from '@/lib/api';
import { usePermission, useAuth } from '@/lib/auth';
import { formatNumber, formatRelative, plural } from '@/lib/format';
import { PLATFORM_ROLE_LABEL } from '@/lib/session';
import { useSocketConnected, useSocketEvent } from '@/lib/socket';
import { actionLabel, LEAD_STATUSES, leadStatusMeta, restaurantStatusMeta } from './labels';
import { StatCard } from './StatCard';

export const overviewKey = ['platform', 'overview'] as const;
const recentKey = ['platform', 'activity', 'recent'] as const;

/** /dashboard — counts and recent activity for the platform team (SCANZAA.md Prompt 15). */
export function PlatformOverview() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canSeeActivity = usePermission(Permission.ACTIVITY_VIEW);
  const canCreate = usePermission(Permission.RESTAURANT_CREATE_DELETE);
  const isSales = user?.platformRole === 'SALES_EXECUTIVE';

  const overview = useQuery({
    queryKey: overviewKey,
    queryFn: () => apiGet<PlatformOverviewDto>('/platform/overview'),
    refetchInterval: 60_000,
  });
  const recent = useQuery({
    queryKey: recentKey,
    queryFn: () => apiGetPage<ActivityDto>('/platform/activity', { params: { limit: 8 } }),
    enabled: canSeeActivity,
  });

  // Super admins get activity:new (platform:admins room): keep the numbers and the feed fresh.
  useSocketConnected(user?.platformRole === 'SUPER_ADMIN');
  useSocketEvent('activity:new', () => {
    void qc.invalidateQueries({ queryKey: recentKey });
    void qc.invalidateQueries({ queryKey: overviewKey });
  });

  const data = overview.data;
  const first = user?.name.split(' ')[0] ?? '';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Hello, {first}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {user?.platformRole ? PLATFORM_ROLE_LABEL[user.platformRole] : ''}
            {isSales
              ? ' · your leads and the restaurants they became'
              : ' · across all restaurants'}
          </p>
        </div>
        {canCreate && (
          <Button asChild>
            <Link href="/dashboard/restaurants/new">Add website</Link>
          </Button>
        )}
      </div>

      {overview.isError ? (
        <div className="rounded-2xl border border-line bg-white">
          <EmptyState
            title="Couldn’t load the numbers"
            description="Check your connection and try again."
            action={
              <Button variant="outline" onClick={() => void overview.refetch()}>
                Try again
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label={isSales ? 'Your restaurants' : 'Restaurants'}
            value={data?.restaurants.total}
            icon={Store}
            href="/dashboard/restaurants"
          >
            {data && (
              <span className="flex flex-wrap gap-1.5">
                {(['ACTIVE', 'DRAFT', 'SUSPENDED'] as const).map((s) => (
                  <Badge key={s} tone={restaurantStatusMeta[s].tone}>
                    {formatNumber(data.restaurants.byStatus[s])}{' '}
                    {restaurantStatusMeta[s].label.toLowerCase()}
                  </Badge>
                ))}
              </span>
            )}
          </StatCard>
          {!isSales && (
            <StatCard label="Orders today" value={data?.ordersToday} icon={ClipboardList}>
              Since midnight IST, all restaurants, cancelled excluded.
            </StatCard>
          )}
          {!isSales && (
            <StatCard
              label="Active team"
              value={data?.team ? data.team.admins + data.team.salesExecutives : undefined}
              icon={UsersRound}
              href={user?.platformRole === 'SUPER_ADMIN' ? '/dashboard/team' : undefined}
            >
              {data?.team &&
                `${plural(data.team.admins, 'admin')} · ${plural(data.team.salesExecutives, 'sales executive')}`}
            </StatCard>
          )}
          <StatCard
            label={isSales ? 'Your leads' : 'Leads'}
            value={data?.leads.total}
            icon={Target}
            href="/dashboard/leads"
          >
            {data && (
              <span className="flex flex-wrap gap-1.5">
                {LEAD_STATUSES.filter((s) => data.leads.byStatus[s] > 0).map((s) => (
                  <Badge key={s} tone={leadStatusMeta[s].tone}>
                    {formatNumber(data.leads.byStatus[s])} {leadStatusMeta[s].label.toLowerCase()}
                  </Badge>
                ))}
              </span>
            )}
          </StatCard>
        </div>
      )}

      {canSeeActivity && (
        <section
          aria-labelledby="recent-title"
          className="rounded-2xl border border-line bg-white shadow-card"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 id="recent-title" className="font-semibold text-ink">
                Recent activity
              </h2>
              {user?.platformRole === 'ADMIN' && (
                <p className="text-sm text-muted">Your own actions</p>
              )}
            </div>
            <Button asChild variant="ghost" size="sm" rightIcon={<ArrowRight />}>
              <Link href="/dashboard/activity">Activity log</Link>
            </Button>
          </div>
          {recent.isPending ? (
            <div className="p-5">
              <SkeletonText lines={5} />
            </div>
          ) : recent.isError ? (
            <p className="p-5 text-sm text-muted">Couldn’t load recent activity.</p>
          ) : recent.data.data.length === 0 ? (
            <p className="p-5 text-sm text-muted">Nothing yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.data.data.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium text-ink">{a.actor.name}</span>{' '}
                    <span className="text-slate-700">{actionLabel(a.action).toLowerCase()}</span>
                  </span>
                  <time dateTime={a.createdAt} className="shrink-0 text-xs text-muted">
                    {formatRelative(a.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
