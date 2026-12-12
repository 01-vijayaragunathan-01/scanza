'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BellRing,
  Download,
  FileDown,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  Rows3,
  Trash2,
  Users,
  ExternalLink,
} from 'lucide-react';
import {
  Permission,
  type BillSummaryDto,
  type BulkCreateTablesResult,
  type PaginationMeta,
  type RestaurantDetailDto,
  type TableDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  ApiError,
  apiDelete,
  apiGet,
  apiGetPage,
  apiPatch,
  apiPost,
  getErrorMessage,
} from '@/lib/api';
import { usePermission } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatRelative, plural } from '@/lib/format';
import { useSocketEvent, useSocketRoom } from '@/lib/socket';
import { toast } from '@/lib/toast';
import { BillModal } from './BillModal';
import {
  BulkTablesModal,
  TableModal,
  type BulkFormValues,
  type TableFormValues,
} from './TableForms';

/** Files from the API come with Content-Disposition: attachment, so the page stays put. */
function download(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
}

/** A "calling the waiter" alert stays on the card this long. */
const CALL_TTL_MS = 3 * 60_000;

/** /r/[restaurantId]/tables — tables, QR codes and open sessions (SCANZAA.md Prompt 17). */
export function TablesManager({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const base = `/restaurants/${restaurantId}`;
  const api = `/api/v1${base}`;
  const tablesKey = ['r', restaurantId, 'tables'] as const;
  const canSettle = usePermission(Permission.ORDER_MARK_SERVED, restaurantId);

  const [editing, setEditing] = useState<TableDto | null | undefined>(undefined);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bill, setBill] = useState<BillSummaryDto | null>(null);
  const [calls, setCalls] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());

  const tables = useQuery({
    queryKey: tablesKey,
    // One page holds up to 100 tables; ask for more pages if a restaurant ever has more.
    queryFn: async () => {
      const first = await apiGetPage<TableDto>(`${base}/tables`, { params: { limit: 100 } });
      const rest: TableDto[] = [];
      for (let page = 2; page <= first.meta.totalPages; page++) {
        rest.push(
          ...(await apiGetPage<TableDto>(`${base}/tables`, { params: { limit: 100, page } })).data,
        );
      }
      return { data: [...first.data, ...rest], meta: first.meta as PaginationMeta };
    },
    refetchInterval: 30_000,
  });
  const restaurant = useQuery({
    queryKey: ['r', restaurantId, 'detail'],
    queryFn: () => apiGet<RestaurantDetailDto>(base),
    staleTime: 5 * 60_000,
  });
  const list = tables.data?.data ?? [];

  // Live occupancy: orders open sessions, closing frees them; guests can call a waiter.
  useSocketRoom('join:restaurant', { restaurantId });
  const refreshTables = () => void qc.invalidateQueries({ queryKey: tablesKey });
  useSocketEvent('order:created', refreshTables);
  useSocketEvent('order:updated', refreshTables);
  useSocketEvent('table:called', (e) => {
    if (e.restaurantId !== restaurantId) return;
    setCalls((c) => ({ ...c, [e.tableId]: Date.parse(e.calledAt) }));
    toast.info(`${e.tableLabel} is calling a waiter`);
  });
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const calling = (id: string) => (calls[id] ?? 0) > now - CALL_TTL_MS;

  // Forget selections of tables that no longer exist.
  const ids = list.map((t) => t.id).join(',');
  useEffect(() => {
    setSelected((s) => {
      const keep = new Set([...s].filter((id) => ids.split(',').includes(id)));
      return keep.size === s.size ? s : keep;
    });
  }, [ids]);

  const save = useMutation({
    mutationFn: (v: TableFormValues) =>
      editing
        ? apiPatch<TableDto>(`${base}/tables/${editing.id}`, v)
        : apiPost<TableDto>(`${base}/tables`, { label: v.label, seats: v.seats }),
    onSuccess: (t) => {
      toast.success(editing ? `${t.label} saved` : `${t.label} added`);
      setEditing(undefined);
      refreshTables();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
  const bulk = useMutation({
    mutationFn: (v: BulkFormValues) => apiPost<BulkCreateTablesResult>(`${base}/tables/bulk`, v),
    onSuccess: (r) => {
      setBulkOpen(false);
      refreshTables();
      if (r.created.length === 0) toast.info('Those tables already exist');
      else
        toast.success(
          `${plural(r.created.length, 'table')} added${
            r.skipped.length ? ` · ${r.skipped.length} already existed` : ''
          }`,
        );
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const toggleActive = async (t: TableDto) => {
    try {
      await apiPatch(`${base}/tables/${t.id}`, { isActive: !t.isActive });
      toast.success(t.isActive ? `${t.label} is out of use` : `${t.label} is back in use`);
      refreshTables();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const regenerate = async (t: TableDto) => {
    const ok = await confirm({
      title: `New QR code for ${t.label}?`,
      description:
        'The printed code stops working at once. Print and stick the new one on the table. Open orders are not affected.',
      confirmLabel: 'Make a new code',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiPost(`${base}/tables/${t.id}/regenerate-qr`);
      toast.success(`${t.label} has a new QR code`);
      refreshTables();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const remove = async (t: TableDto) => {
    const ok = await confirm({
      title: `Delete ${t.label}?`,
      description:
        'Its QR code stops working. Tables with past orders can only be taken out of use.',
      confirmLabel: 'Delete table',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiDelete(`${base}/tables/${t.id}`);
      toast.success(`${t.label} deleted`);
      refreshTables();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && t.isActive) {
        const off = await confirm({
          title: `${t.label} has order history`,
          description:
            'It can’t be deleted, but you can take it out of use: its QR code stops taking orders.',
          confirmLabel: 'Take out of use',
        });
        if (off) await toggleActive(t);
      } else {
        toast.error(getErrorMessage(err));
      }
    }
  };

  const closeSession = async (t: TableDto) => {
    const ok = await confirm({
      title: `Close ${t.label}’s session?`,
      description:
        'Prints the bill and frees the table. Orders still being prepared must be served or cancelled first.',
      confirmLabel: 'Close & show bill',
    });
    if (!ok) return;
    try {
      const b = await apiPost<BillSummaryDto>(`${base}/tables/${t.id}/close-session`);
      setBill(b);
      setCalls((c) => ({ ...c, [t.id]: 0 }));
      refreshTables();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const active = list.filter((t) => t.isActive);
  const occupied = active.filter((t) => t.openSession).length;
  const sheetIds = selected.size > 0 ? [...selected] : null;
  const sheetHref = `${api}/tables/qr-sheet.pdf${sheetIds ? `?ids=${sheetIds.join(',')}` : ''}`;
  const toggleSelect = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <PageHeader
        title="Tables & QR"
        description="Each table has its own QR code. Guests scan it to see the menu and order."
        actions={
          <>
            <Button variant="outline" leftIcon={<Rows3 />} onClick={() => setBulkOpen(true)}>
              Add several
            </Button>
            <Button leftIcon={<Plus />} onClick={() => setEditing(null)}>
              Add table
            </Button>
          </>
        }
      />

      {list.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
          <p className="text-sm text-muted" aria-live="polite">
            <span className="font-semibold text-ink">{occupied}</span> of {active.length} tables
            occupied
            {selected.size > 0 && <> · {selected.size} selected</>}
          </p>
          <div className="flex flex-wrap gap-2">
            {selected.size > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                Clear selection
              </Button>
            )}
            <Button variant="outline" size="sm" leftIcon={<FileDown />} asChild>
              <a href={sheetHref} target="_blank" rel="noopener">
                {selected.size > 0
                  ? `QR sheet for ${plural(selected.size, 'table')} (PDF)`
                  : 'QR sheet, all tables (PDF)'}
              </a>
            </Button>
          </div>
        </div>
      )}

      {tables.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : tables.isError ? (
        <EmptyState
          title="Couldn’t load the tables"
          description={getErrorMessage(tables.error)}
          action={
            <Button variant="outline" onClick={() => void tables.refetch()}>
              Try again
            </Button>
          }
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid />}
          title="No tables yet"
          description="Add your tables to get a QR code for each one, then print the QR sheet."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button leftIcon={<Rows3 />} onClick={() => setBulkOpen(true)}>
                Add several
              </Button>
              <Button variant="outline" leftIcon={<Plus />} onClick={() => setEditing(null)}>
                Add one
              </Button>
            </div>
          }
        />
      ) : (
        <ul
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
          aria-label="Tables"
        >
          {list.map((t) => {
            const items: MenuItem[] = [
              { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(t) },
              {
                label: 'Download QR (PNG)',
                icon: <Download />,
                onSelect: () => download(`${api}/tables/${t.id}/qr.png?download=true`),
              },
              {
                // What the QR opens (the customer's menu for this table): handy for testing without a camera.
                label: 'Open customer page',
                icon: <ExternalLink />,
                onSelect: () => window.open(t.qrUrl, '_blank', 'noopener'),
              },
              { label: 'New QR code', icon: <RefreshCw />, onSelect: () => void regenerate(t) },
              {
                label: t.isActive ? 'Take out of use' : 'Put back in use',
                icon: <QrCode />,
                onSelect: () => void toggleActive(t),
              },
              { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => void remove(t) },
            ];
            return (
              <li key={t.id}>
                <TableCard
                  table={t}
                  qrSrc={`${api}/tables/${t.id}/qr.svg?v=${t.qrToken}`}
                  selected={selected.has(t.id)}
                  onSelect={() => toggleSelect(t.id)}
                  calling={calling(t.id)}
                  menu={items}
                  action={
                    t.openSession && canSettle ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<ReceiptText />}
                        onClick={() => void closeSession(t)}
                      >
                        Close &amp; bill
                      </Button>
                    ) : null
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      <TableModal
        open={editing !== undefined}
        table={editing ?? null}
        busy={save.isPending}
        onClose={() => setEditing(undefined)}
        onSubmit={(v) => save.mutate(v)}
      />
      <BulkTablesModal
        open={bulkOpen}
        busy={bulk.isPending}
        onClose={() => setBulkOpen(false)}
        onSubmit={(v) => bulk.mutate(v)}
      />
      <BillModal bill={bill} restaurant={restaurant.data} onClose={() => setBill(null)} />
    </>
  );
}

function TableCard({
  table: t,
  qrSrc,
  selected,
  onSelect,
  calling,
  menu,
  action,
}: {
  table: TableDto;
  qrSrc: string;
  selected: boolean;
  onSelect: () => void;
  calling: boolean;
  menu: MenuItem[];
  action: ReactNode;
}) {
  const status = !t.isActive
    ? { tone: 'neutral' as const, text: 'Out of use' }
    : t.openSession
      ? { tone: 'warning' as const, text: 'Occupied' }
      : { tone: 'success' as const, text: 'Free' };
  return (
    <article
      className={cn(
        'flex h-full flex-col gap-3 rounded-2xl border bg-card p-4 shadow-card transition-colors',
        selected ? 'border-brand-500 ring-2 ring-brand-200 dark:ring-brand-500/30' : 'border-line',
        calling && 'border-amber-400 ring-2 ring-amber-200 dark:ring-amber-500/30',
        !t.isActive && 'bg-surface',
      )}
      aria-labelledby={`table-${t.id}`}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          aria-label={`Select ${t.label} for the QR sheet`}
          className="mt-1 size-4 accent-brand-700"
        />
        <div className="min-w-0 flex-1">
          <h3 id={`table-${t.id}`} className="font-heading text-lg font-semibold leading-tight">
            {t.label}
          </h3>
          <p className="flex items-center gap-1 text-sm text-muted">
            <Users className="size-3.5" aria-hidden /> {plural(t.seats, 'seat')}
          </p>
        </div>
        <Menu
          label={`${t.label} options`}
          trigger={<MoreHorizontal />}
          triggerProps={{ variant: 'ghost', size: 'icon', className: 'size-8' }}
          items={menu}
        />
      </div>
      <div className="flex items-end gap-3">
        <Image
          src={qrSrc}
          alt={`QR code for ${t.label}`}
          width={88}
          height={88}
          unoptimized
          className={cn('rounded-md border border-line bg-white p-1', !t.isActive && 'opacity-40')}
        />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <Badge tone={status.tone} dot>
            {status.text}
          </Badge>
          {t.openSession && (
            <span className="text-xs text-muted">
              since {formatRelative(t.openSession.openedAt)}
            </span>
          )}
          {calling && (
            <Badge tone="warning">
              <BellRing className="size-3" aria-hidden /> Calling waiter
            </Badge>
          )}
        </div>
      </div>
      {action && <div className="mt-auto border-t border-line pt-3">{action}</div>}
    </article>
  );
}
