'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, UserRoundCog } from 'lucide-react';
import {
  actingRestaurantRole,
  canTransitionOrder,
  Permission,
  type OrderDto,
  ORDER_SOURCE_LABEL,
  ORDER_TYPE_LABEL,
  type OrderSource,
  type OrderType,
  type OrderStatus,
  type StaffMemberDto,
  orderPlaceLabel,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { apiPatch } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth';
import { formatRelative, plural, todayIst } from '@/lib/format';
import { toast } from '@/lib/toast';
import { ORDER_STATUS_LABEL } from '../orderLabels';
import { useAlerts } from './alerts';
import { LiveBadge, SoundToggle } from './LiveBits';
import { OrderCard } from './OrderCard';
import { fetchAll, useLiveOrders, useNow } from './useLiveOrders';

const ACTIVE: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'];
const UNASSIGNED = '__none';

/**
 * Manager live board (/r/[id]/orders): every active order with filters; accept, serve, cancel (with reason),
 * reassign waiter; a waiter activity panel. Platform admins see it read-only (the API refuses their changes).
 */
export function LiveBoard({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const base = `/restaurants/${restaurantId}`;
  const { membership, user } = useAuth();
  const role = actingRestaurantRole(user?.platformRole, membership(restaurantId)?.role);
  const canCancel = usePermission(Permission.ORDER_CANCEL, restaurantId);
  const canReassign = usePermission(Permission.ORDER_REASSIGN, restaurantId);
  const canSeeStaff = usePermission(Permission.STAFF_CREW_MANAGE, restaurantId);
  const { alert, soundOn, soundWanted, setSound } = useAlerts();
  const now = useNow(15_000);

  // Today's orders feed the waiter panel; refreshed a moment after any order event.
  const todayKey = ['r', restaurantId, 'orders', 'today'] as const;
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pending.current) clearTimeout(pending.current);
    },
    [],
  );
  const { orders, query, connected, upsert } = useLiveOrders(
    restaurantId,
    ({ order: o, isNew }) => {
      if (isNew) {
        toast.info(`New order #${o.orderNumber} · ${orderPlaceLabel(o)}`, { id: `new-${o.id}` });
        alert('new');
      }
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(() => void qc.invalidateQueries({ queryKey: todayKey }), 1500);
    },
  );

  const today = useQuery({
    queryKey: todayKey,
    queryFn: () => fetchAll<OrderDto>(`${base}/orders`, { date: todayIst() }),
    refetchInterval: 120_000,
  });
  const staff = useQuery({
    queryKey: ['r', restaurantId, 'staff', 'waiters'],
    queryFn: () => fetchAll<StaffMemberDto>(`${base}/staff`, { role: 'WAITER', isActive: true }),
    enabled: canSeeStaff,
    staleTime: 60_000,
  });
  const waiters = useMemo(
    () => [...(staff.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [staff.data],
  );

  // ---- filters ----
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [source, setSource] = useState<OrderSource | ''>('');
  const [orderType, setOrderType] = useState<OrderType | ''>('');
  const [waiter, setWaiter] = useState('');
  const [search, setSearch] = useState('');
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    return orders.filter(
      (o) =>
        (!status || o.status === status) &&
        (!source || o.source === source) &&
        (!orderType || o.orderType === orderType) &&
        (!waiter || (waiter === UNASSIGNED ? !o.waiter : o.waiter?.id === waiter)) &&
        (!q || orderPlaceLabel(o).toLowerCase().includes(q) || String(o.orderNumber) === q),
    );
  }, [orders, status, source, orderType, waiter, search]);
  const filtered = status || source || orderType || waiter || search.trim();
  const countBy = (s: OrderStatus) => orders.filter((o) => o.status === s).length;

  // ---- actions ----
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const run = async (o: OrderDto, fn: () => Promise<OrderDto>, done: string) => {
    setBusy((s) => new Set(s).add(o.id));
    try {
      upsert(await fn());
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(err);
      void query.refetch();
      return false;
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(o.id);
        return n;
      });
    }
  };
  const move = (o: OrderDto, to: OrderStatus, reason?: string) =>
    run(
      o,
      () => apiPatch<OrderDto>(`${base}/orders/${o.id}/status`, { status: to, reason }),
      to === 'CANCELLED'
        ? `#${o.orderNumber} cancelled`
        : `#${o.orderNumber} ${ORDER_STATUS_LABEL[to].toLowerCase()}`,
    );

  const [cancelling, setCancelling] = useState<OrderDto | null>(null);
  const [reason, setReason] = useState('');
  const [reassigning, setReassigning] = useState<OrderDto | null>(null);
  const [assignTo, setAssignTo] = useState('');

  // ---- waiter activity ----
  const activity = useMemo(
    () =>
      waiters.map((w) => {
        const day = today.data ?? [];
        const served = day.filter((o) => o.servedBy?.id === w.userId);
        const lastServed = served
          .map((o) => o.servedAt)
          .filter((t): t is string => !!t)
          .sort()
          .at(-1);
        return {
          waiter: w,
          active: orders.filter((o) => o.waiter?.id === w.userId).length,
          ready: orders.filter((o) => o.waiter?.id === w.userId && o.status === 'READY').length,
          taken: day.filter((o) => o.source === 'WAITER' && o.waiter?.id === w.userId).length,
          served: served.length,
          lastServed,
        };
      }),
    [waiters, today.data, orders],
  );
  const unassigned = orders.filter((o) => !o.waiter).length;

  return (
    <>
      <PageHeader
        title="Live orders"
        description="Every order in progress, updated as it happens."
        actions={
          <>
            <LiveBadge connected={connected} />
            <SoundToggle
              soundOn={soundOn}
              soundWanted={soundWanted}
              setSound={(on) => void setSound(on)}
            />
          </>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {/* Filters */}
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <Input
                type="search"
                aria-label="Find a table or order number"
                placeholder="Table or #number"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              aria-label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as OrderStatus | '')}
              options={[
                { value: '', label: `All active (${orders.length})` },
                ...ACTIVE.map((s) => ({
                  value: s,
                  label: `${ORDER_STATUS_LABEL[s]} (${countBy(s)})`,
                })),
              ]}
            />
            <Select
              aria-label="Source"
              value={source}
              onChange={(e) => setSource(e.target.value as OrderSource | '')}
              options={[
                { value: '', label: 'Every source' },
                ...(Object.keys(ORDER_SOURCE_LABEL) as OrderSource[]).map((s) => ({
                  value: s,
                  label: `${ORDER_SOURCE_LABEL[s]} orders`,
                })),
              ]}
            />
            <Select
              aria-label="Dine in or takeaway"
              value={orderType}
              onChange={(e) => setOrderType(e.target.value as OrderType | '')}
              options={[
                { value: '', label: 'Dine in and takeaway' },
                { value: 'DINE_IN', label: ORDER_TYPE_LABEL.DINE_IN },
                { value: 'TAKEAWAY', label: ORDER_TYPE_LABEL.TAKEAWAY },
              ]}
            />
            <Select
              aria-label="Waiter"
              value={waiter}
              onChange={(e) => setWaiter(e.target.value)}
              options={[
                { value: '', label: 'Any waiter' },
                { value: UNASSIGNED, label: `Unassigned (${unassigned})` },
                ...waiters.map((w) => ({ value: w.userId, label: w.name })),
              ]}
            />
          </div>

          {query.isPending ? (
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-52 rounded-2xl" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState
              title={filtered ? 'No orders match' : 'No orders in progress'}
              description={
                filtered
                  ? 'Try other filters.'
                  : 'New orders appear here the moment they’re placed.'
              }
              action={
                filtered ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setStatus('');
                      setSource('');
                      setOrderType('');
                      setWaiter('');
                      setSearch('');
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {shown.map((o) => {
                const isBusy = busy.has(o.id);
                return (
                  <li key={o.id}>
                    <OrderCard
                      order={o}
                      now={now}
                      actions={
                        <>
                          {o.status === 'PLACED' &&
                            canTransitionOrder(role, 'PLACED', 'ACCEPTED') && (
                              <Button
                                size="sm"
                                loading={isBusy}
                                onClick={() => void move(o, 'ACCEPTED')}
                              >
                                Accept
                              </Button>
                            )}
                          {o.status === 'READY' && canTransitionOrder(role, 'READY', 'SERVED') && (
                            <Button
                              size="sm"
                              loading={isBusy}
                              onClick={() => void move(o, 'SERVED')}
                            >
                              Mark served
                            </Button>
                          )}
                          {canReassign && waiters.length > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              leftIcon={<UserRoundCog />}
                              disabled={isBusy}
                              onClick={() => {
                                setAssignTo(o.waiter?.id ?? '');
                                setReassigning(o);
                              }}
                            >
                              {o.waiter ? 'Reassign' : 'Assign'}
                            </Button>
                          )}
                          {canCancel && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-danger hover:bg-red-50 dark:hover:bg-red-500/15"
                              disabled={isBusy}
                              onClick={() => {
                                setReason('');
                                setCancelling(o);
                              }}
                            >
                              Cancel
                            </Button>
                          )}
                        </>
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Waiter activity */}
        <aside
          aria-labelledby="waiters-title"
          className="rounded-2xl border border-line bg-card p-5 shadow-card"
        >
          <h2 id="waiters-title" className="font-heading text-lg font-semibold">
            Waiters today
          </h2>
          {!canSeeStaff ? (
            <p className="mt-2 text-sm text-muted">Only owners and managers see the team.</p>
          ) : staff.isPending ? (
            <Skeleton className="mt-3 h-32" />
          ) : activity.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No active waiters. Add them under Staff.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {activity.map((a) => (
                <li key={a.waiter.userId} className="py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">{a.waiter.name}</span>
                    {a.ready > 0 && (
                      <span className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {a.ready} ready
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-muted">
                    {plural(a.active, 'active order')} · {a.served} served · {a.taken} taken
                  </p>
                  <p className="text-xs text-muted">
                    {a.lastServed
                      ? `Last served ${formatRelative(a.lastServed, now)}`
                      : 'Nothing served yet today'}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {unassigned > 0 && canSeeStaff && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
              {plural(unassigned, 'order')} without a waiter.
            </p>
          )}
        </aside>
      </div>

      <Modal
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title={cancelling ? `Cancel order #${cancelling.orderNumber}?` : ''}
        description="The guests and the kitchen see it as cancelled. This can’t be undone."
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelling(null)}>
              Keep order
            </Button>
            <Button
              variant="danger"
              disabled={reason.trim().length < 3}
              loading={cancelling ? busy.has(cancelling.id) : false}
              onClick={async () => {
                if (!cancelling) return;
                if (await move(cancelling, 'CANCELLED', reason.trim())) setCancelling(null);
              }}
            >
              Cancel order
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          hint="Shown to the guests. At least 3 characters."
          rows={2}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Guests left, out of paneer"
        />
      </Modal>

      <Modal
        open={reassigning !== null}
        onClose={() => setReassigning(null)}
        title={
          reassigning
            ? `Waiter for #${reassigning.orderNumber} · ${orderPlaceLabel(reassigning)}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setReassigning(null)}>
              Close
            </Button>
            <Button
              loading={reassigning ? busy.has(reassigning.id) : false}
              disabled={!reassigning || assignTo === (reassigning.waiter?.id ?? '')}
              onClick={async () => {
                if (!reassigning) return;
                const o = reassigning;
                const name = waiters.find((w) => w.userId === assignTo)?.name;
                const ok = await run(
                  o,
                  () =>
                    apiPatch<OrderDto>(`${base}/orders/${o.id}/waiter`, {
                      waiterId: assignTo || null,
                    }),
                  name ? `#${o.orderNumber} is now ${name}’s` : `#${o.orderNumber} unassigned`,
                );
                if (ok) setReassigning(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Select
          label="Waiter"
          value={assignTo}
          onChange={(e) => setAssignTo(e.target.value)}
          options={[
            { value: '', label: 'Nobody (unassigned)' },
            ...waiters.map((w) => ({ value: w.userId, label: w.name })),
          ]}
        />
        <p className="mt-2 text-sm text-muted">
          The order moves to their “My orders” list and they get the ready alert.
        </p>
      </Modal>
    </>
  );
}
