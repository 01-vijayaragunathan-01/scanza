'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  Globe,
  LayoutDashboard,
  LayoutGrid,
  List,
  MoreHorizontal,
  Palette,
  Plus,
  Power,
  Rocket,
  Search,
  Store,
} from 'lucide-react';
import { can, Permission, type RestaurantStatus, type RestaurantSummaryDto } from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiGetPage, apiPatch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatDate, formatNumber } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { toast } from '@/lib/toast';
import { orderingChannelsLabel, restaurantStatusMeta } from './labels';

const PAGE_SIZE = 12;
const restaurantsKey = ['restaurants'] as const;
const VIEW_KEY = 'scanzaa:restaurants-view';
type View = 'cards' | 'table';

/** /dashboard/restaurants — every website (sales execs: the ones from their leads). SCANZAA.md Prompt 15. */
export function RestaurantsList() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const role = user?.platformRole;
  const canCreate = can(role, Permission.RESTAURANT_CREATE_DELETE);
  const canSuspend = can(role, Permission.RESTAURANT_SUSPEND);
  const canEditTheme = can(role, Permission.RESTAURANT_THEME_EDIT);
  // The restaurant dashboard lets Super Admins / Admins in (same rule as the API's requireRestaurantRole).
  const canOpenDashboard = role === 'SUPER_ADMIN' || role === 'ADMIN';

  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [status, setStatus] = useState<'' | RestaurantStatus>('');
  const [compliance, setCompliance] = useState<'' | ComplianceFilter>('');
  const [view, setView] = useState<View>('cards');
  const search = useDebouncedValue(searchText.trim());

  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved === 'cards' || saved === 'table') setView(saved);
  }, []);
  const chooseView = (v: View) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };

  const params = {
    page,
    limit: PAGE_SIZE,
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(compliance ? { compliance } : {}),
  };
  const list = useQuery({
    queryKey: [...restaurantsKey, 'list', params],
    queryFn: () => apiGetPage<RestaurantSummaryDto>('/restaurants', { params }),
    placeholderData: keepPreviousData,
  });

  const changeStatus = useMutation({
    mutationFn: (v: { r: RestaurantSummaryDto; status: RestaurantStatus }) =>
      apiPatch(`/restaurants/${v.r.id}/status`, { status: v.status }),
    onSuccess: (_d, v) => {
      toast.success(
        v.status === 'SUSPENDED'
          ? `${v.r.name} suspended`
          : v.status === 'ACTIVE' && v.r.status === 'DRAFT'
            ? `${v.r.name} is live`
            : `${v.r.name} is live again`,
      );
      void qc.invalidateQueries({ queryKey: restaurantsKey });
      void qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
    onError: (err) => toast.error(err),
  });

  const publish = async (r: RestaurantSummaryDto) => {
    const ok = await confirm({
      title: `Publish ${r.name}?`,
      description: `The site goes live at ${r.siteUrl.replace(/^https?:\/\//, '')} and guests can order from its QR codes.`,
      confirmLabel: 'Publish',
    });
    if (ok) changeStatus.mutate({ r, status: 'ACTIVE' });
  };

  const actionsFor = (r: RestaurantSummaryDto): MenuItem[] => {
    const items: MenuItem[] = [];
    if (canOpenDashboard)
      items.push({ label: 'Open dashboard', icon: <LayoutDashboard />, href: `/r/${r.id}` });
    if (canEditTheme) {
      items.push({
        label: 'Edit theme & details',
        icon: <Palette />,
        href: `/dashboard/restaurants/${r.id}/edit`,
      });
      items.push({ label: 'Design website', icon: <Globe />, href: `/r/${r.id}/website` });
    }
    if (canSuspend) {
      if (r.status === 'DRAFT') {
        items.push({
          label: 'Publish',
          icon: <Rocket />,
          onSelect: () => void publish(r),
        });
      } else if (r.status === 'ACTIVE') {
        items.push({
          label: 'Suspend',
          icon: <Power />,
          danger: true,
          onSelect: async () => {
            const ok = await confirm({
              title: `Suspend ${r.name}?`,
              description:
                'The public site shows “Temporarily unavailable” and guests can’t order. Staff can still sign in. You can reactivate it any time.',
              confirmLabel: 'Suspend',
              danger: true,
            });
            if (ok) changeStatus.mutate({ r, status: 'SUSPENDED' });
          },
        });
      } else {
        items.push({
          label: 'Reactivate',
          icon: <Power />,
          onSelect: () => changeStatus.mutate({ r, status: 'ACTIVE' }),
        });
      }
    }
    return items;
  };

  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;
  const filtered = Boolean(search || status);

  const siteLink = (r: RestaurantSummaryDto, className?: string) =>
    r.status === 'DRAFT' ? (
      // Drafts have no public site yet: show where it will be, not a link to a closed page.
      <span
        className={cn(
          'inline-flex max-w-full min-w-0 items-center gap-1 text-sm text-muted',
          className,
        )}
        title="The site opens when the restaurant is published"
      >
        <span className="truncate">{r.siteUrl.replace(/^https?:\/\//, '')}</span>
        <span className="shrink-0">· not live yet</span>
      </span>
    ) : (
      <a
        href={r.siteUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          'inline-flex max-w-full min-w-0 items-center gap-1 rounded text-sm text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600 dark:text-brand-300 dark:hover:text-brand-300',
          className,
        )}
      >
        <span className="truncate">{r.siteUrl.replace(/^https?:\/\//, '')}</span>
        <ExternalLink className="size-3.5 shrink-0" aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    );

  const rowMenu = (r: RestaurantSummaryDto) => {
    const items = actionsFor(r);
    return items.length > 0 ? (
      <Menu
        label={`Actions for ${r.name}`}
        trigger={<MoreHorizontal />}
        triggerProps={{ size: 'icon', className: 'size-9' }}
        items={items}
      />
    ) : null;
  };

  const columns: DataTableColumn<RestaurantSummaryDto>[] = [
    {
      id: 'name',
      header: 'Restaurant',
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={r.name} src={r.logoUrl ?? undefined} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{r.name}</p>
            {siteLink(r, 'max-w-56')}
          </div>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge tone={restaurantStatusMeta[r.status].tone}>
          {restaurantStatusMeta[r.status].label}
        </Badge>
      ),
    },
    {
      id: 'compliance',
      header: 'GSTIN / FSSAI',
      hideOnMobile: true,
      cell: (r) => <ComplianceBadge r={r} />,
    },
    {
      id: 'mode',
      header: 'Ordering',
      hideOnMobile: true,
      cell: (r) => <span className="text-sm">{orderingChannelsLabel(r)}</span>,
    },
    {
      id: 'counts',
      header: 'Tables · dishes · staff',
      hideOnMobile: true,
      cell: (r) => (
        <span className="text-sm tabular-nums text-ink/80">
          {r.counts.tables} · {r.counts.dishes} · {r.counts.staff}
        </span>
      ),
    },
    {
      id: 'created',
      header: 'Created',
      hideOnMobile: true,
      cell: (r) => <span className="text-sm text-ink/80">{formatDate(r.createdAt)}</span>,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: rowMenu,
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Restaurants"
          description={
            role === 'SALES_EXECUTIVE'
              ? 'Websites created from your leads.'
              : 'Every restaurant website on Scanzaa.'
          }
        />
        {canCreate && (
          <Button asChild leftIcon={<Plus />}>
            <Link href="/dashboard/restaurants/new">Add website</Link>
          </Button>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          aria-label="Search by name or web address"
          placeholder="Search by name or web address"
          leading={<Search />}
          value={searchText}
          onChange={(e) => {
            setSearchText(e.target.value);
            setPage(1);
          }}
          wrapperClassName="sm:flex-1"
        />
        <Select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as '' | RestaurantStatus);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any status' },
            { value: 'ACTIVE', label: 'Live' },
            { value: 'DRAFT', label: 'Draft' },
            { value: 'SUSPENDED', label: 'Suspended' },
          ]}
          wrapperClassName="sm:w-44"
        />
        <Select
          aria-label="GSTIN / FSSAI verification"
          value={compliance}
          onChange={(e) => {
            setCompliance(e.target.value as '' | ComplianceFilter);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any verification' },
            { value: 'UNVERIFIED', label: 'Needs verifying' },
            { value: 'VERIFIED', label: 'Verified' },
            { value: 'REJECTED', label: 'Rejected' },
            { value: 'MISSING', label: 'No GSTIN / FSSAI yet' },
          ]}
          wrapperClassName="sm:w-52"
        />
        <div
          role="group"
          aria-label="View"
          className="inline-flex rounded-lg border border-line bg-card p-0.5"
        >
          {(
            [
              { v: 'cards', label: 'Cards', icon: <LayoutGrid /> },
              { v: 'table', label: 'Table', icon: <List /> },
            ] as const
          ).map((o) => (
            <Button
              key={o.v}
              variant="ghost"
              size="sm"
              aria-pressed={view === o.v}
              leftIcon={o.icon}
              onClick={() => chooseView(o.v)}
              className={cn(
                'h-9',
                view === o.v &&
                  'bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300',
              )}
            >
              {o.label}
            </Button>
          ))}
        </div>
      </div>

      {view === 'table' ? (
        <DataTable
          caption="Restaurants"
          data={rows}
          columns={columns}
          getRowId={(r) => r.id}
          loading={list.isPending}
          empty={
            list.isError
              ? 'Couldn’t load restaurants. Try again.'
              : filtered
                ? 'No restaurant matches these filters.'
                : 'No restaurants yet.'
          }
          pagination={
            list.data ? { page, pageSize: PAGE_SIZE, total, onPageChange: setPage } : undefined
          }
        />
      ) : list.isPending ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <Skeleton className="h-48 rounded-2xl" />
            </li>
          ))}
        </ul>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card">
          <EmptyState
            icon={<Store />}
            title={
              list.isError
                ? 'Couldn’t load restaurants'
                : filtered
                  ? 'No restaurant matches'
                  : 'No restaurants yet'
            }
            description={
              list.isError
                ? 'Check your connection and try again.'
                : filtered
                  ? 'Try another search or status.'
                  : canCreate
                    ? 'Create the first website with “Add website”.'
                    : 'Restaurants created from your leads will show up here.'
            }
          />
        </div>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex flex-col rounded-2xl border border-line bg-card p-5 shadow-card"
              >
                <div className="flex items-start gap-3">
                  <Avatar name={r.name} src={r.logoUrl ?? undefined} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold text-ink">{r.name}</h2>
                    {siteLink(r, 'max-w-full')}
                  </div>
                  {rowMenu(r)}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge tone={restaurantStatusMeta[r.status].tone}>
                    {restaurantStatusMeta[r.status].label}
                  </Badge>
                  <Badge tone="neutral">{orderingChannelsLabel(r)}</Badge>
                  <ComplianceBadge r={r} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-surface p-3 text-center">
                  {(
                    [
                      ['Tables', r.counts.tables],
                      ['Dishes', r.counts.dishes],
                      ['Staff', r.counts.staff],
                    ] as const
                  ).map(([label, n]) => (
                    <div key={label}>
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="font-semibold tabular-nums text-ink">{formatNumber(n)}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2 pt-1">
                  {r.status !== 'DRAFT' ? (
                    <Button asChild variant="outline" size="sm" leftIcon={<ExternalLink />}>
                      <a href={r.siteUrl} target="_blank" rel="noopener noreferrer">
                        Open site<span className="sr-only"> for {r.name} (new tab)</span>
                      </a>
                    </Button>
                  ) : (
                    canSuspend && (
                      <Button
                        size="sm"
                        leftIcon={<Rocket />}
                        loading={changeStatus.isPending && changeStatus.variables?.r.id === r.id}
                        onClick={() => void publish(r)}
                      >
                        Publish<span className="sr-only"> {r.name}</span>
                      </Button>
                    )
                  )}
                  {canOpenDashboard && (
                    <Button asChild variant="ghost" size="sm" leftIcon={<LayoutDashboard />}>
                      <Link href={`/r/${r.id}`}>
                        Dashboard<span className="sr-only"> for {r.name}</span>
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            className="mt-6"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={setPage}
            disabled={list.isFetching}
          />
        </>
      )}
    </>
  );
}

type ComplianceFilter = 'UNVERIFIED' | 'VERIFIED' | 'REJECTED' | 'MISSING';

const COMPLIANCE_BADGE = {
  UNVERIFIED: { label: 'Needs verifying', tone: 'warning' },
  VERIFIED: { label: 'Verified', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
} as const;

/** GSTIN / FSSAI verification (Prompt 23); opens the restaurant's billing settings, where admins verify. */
function ComplianceBadge({ r }: { r: RestaurantSummaryDto }) {
  const meta = r.compliance ? COMPLIANCE_BADGE[r.compliance.status] : null;
  return (
    <Link
      href={`/r/${r.id}/billing/settings`}
      className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      title="GSTIN / FSSAI — open billing settings"
    >
      <Badge tone={meta?.tone ?? 'neutral'}>{meta?.label ?? 'No GSTIN / FSSAI'}</Badge>
    </Link>
  );
}
