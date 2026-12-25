'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  Search,
  UserCheck,
  UsersRound,
} from 'lucide-react';
import {
  RestaurantRole,
  assignableRestaurantRoles,
  canManageStaffRole,
  type CreateStaffResult,
  type StaffMemberDto,
  type UpdateStaffInput,
  type StaffPasswordResetResult,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { TempPasswordModal } from '@/components/platform/TempPasswordModal';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { apiDelete, apiGetPage, apiPatch, apiPost, getErrorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { staffLoginUrl } from '@/lib/env';
import { formatRelative, plural } from '@/lib/format';
import { useRestaurantDetail } from '../live/useLiveOrders';
import { useDebouncedValue } from '@/lib/hooks';
import { toast } from '@/lib/toast';
import { StaffModal, type StaffFormValues } from './StaffModal';
import { WaiterPerformance } from './WaiterPerformance';

const ROLE_ORDER = Object.values(RestaurantRole);
const ROLE_GROUP: Record<RestaurantRole, string> = {
  OWNER: 'Owners',
  MANAGER: 'Managers',
  WAITER: 'Waiters',
  CHEF: 'Chefs',
  CASHIER: 'Cashiers',
};

/** /r/[restaurantId]/staff — the team by role, plus waiter performance (SCANZAA.md Prompt 17). */
export function StaffManager({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { user: me, membership } = useAuth();
  const myRole = membership(restaurantId)?.role;
  const detail = useRestaurantDetail(restaurantId);
  // The sign-in email: the Owner and the Scanzaa team (Super Admin, Admin) may change it.
  const canEditEmail =
    myRole === 'OWNER' || me?.platformRole === 'SUPER_ADMIN' || me?.platformRole === 'ADMIN';
  const assignable = assignableRestaurantRoles(me?.platformRole, myRole);
  const canManage = (m: StaffMemberDto) =>
    m.userId !== me?.id && canManageStaffRole(me?.platformRole, myRole, m.role);

  const base = `/restaurants/${restaurantId}/staff`;
  const staffKey = ['r', restaurantId, 'staff'] as const;
  const [showInactive, setShowInactive] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput.trim().toLowerCase());
  const [editing, setEditing] = useState<StaffMemberDto | null | undefined>(undefined);
  const [temp, setTemp] = useState<{
    title: string;
    name: string;
    email: string;
    password: string;
  } | null>(null);

  // A restaurant team fits in one page; filter on the client so the role groups stay complete.
  const staff = useQuery({
    queryKey: staffKey,
    queryFn: () => apiGetPage<StaffMemberDto>(base, { params: { limit: 100 } }),
  });
  const all = staff.data?.data ?? [];
  const visible = all.filter(
    (m) =>
      (showInactive || m.isActive) &&
      (!search || m.name.toLowerCase().includes(search) || m.email.toLowerCase().includes(search)),
  );
  const inactiveCount = all.filter((m) => !m.isActive).length;
  const refresh = () => void qc.invalidateQueries({ queryKey: staffKey });

  const save = useMutation({
    mutationFn: async (v: StaffFormValues) => {
      if (editing) {
        const changes: UpdateStaffInput = {};
        if (v.name !== editing.name) changes.name = v.name;
        if (canEditEmail && v.email && v.email.toLowerCase() !== editing.email) {
          changes.email = v.email;
        }
        if ((v.phone || null) !== editing.phone) changes.phone = v.phone || null;
        if (v.role !== editing.role) changes.role = v.role;
        if (Object.keys(changes).length > 0) await apiPatch(`${base}/${editing.id}`, changes);
        return null;
      }
      return apiPost<CreateStaffResult>(base, {
        name: v.name,
        email: v.email,
        role: v.role,
        ...(v.phone ? { phone: v.phone } : {}),
      });
    },
    onSuccess: (result) => {
      if (!result) toast.success('Saved');
      else if (result.tempPassword)
        setTemp({
          title: `${result.member.name} is on the team`,
          name: result.member.name,
          email: result.member.email,
          password: result.tempPassword,
        });
      else
        toast.success(
          `${result.member.name} already had a Scanzaa account and can now sign in to this restaurant`,
        );
      setEditing(undefined);
      refresh();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const setActive = async (m: StaffMemberDto, active: boolean) => {
    if (!active) {
      const ok = await confirm({
        title: `Deactivate ${m.name}?`,
        description:
          'They are signed out of this restaurant and can’t use it until you activate them again. Their order history stays.',
        confirmLabel: 'Deactivate',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      if (active) await apiPatch(`${base}/${m.id}`, { isActive: true });
      else await apiDelete(`${base}/${m.id}`);
      toast.success(active ? `${m.name} is active again` : `${m.name} is deactivated`);
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  // Forgot their password, or never got the first one: a new temporary password, shown once.
  const resetPassword = async (m: StaffMemberDto) => {
    const ok = await confirm({
      title: `Reset ${m.name}’s password?`,
      description:
        'You get a new temporary password to send them. Their current password stops working, they are signed out of every device, and they choose a new password at their next sign-in.',
      confirmLabel: 'Reset password',
    });
    if (!ok) return;
    try {
      const r = await apiPost<StaffPasswordResetResult>(`${base}/${m.id}/reset-password`);
      setTemp({
        title: `New password for ${r.member.name}`,
        name: r.member.name,
        email: r.member.email,
        password: r.tempPassword,
      });
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const groups = ROLE_ORDER.map((role) => ({
    role,
    members: visible.filter((m) => m.role === role),
  })).filter((g) => g.members.length > 0);
  const waiters = all.filter((m) => m.role === 'WAITER' && m.isActive);

  return (
    <>
      <PageHeader
        title="Staff"
        description="Who can sign in to this restaurant, and what they can do."
        actions={
          assignable.length > 0 && (
            <Button leftIcon={<Plus />} onClick={() => setEditing(null)}>
              Add staff
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <Input
          type="search"
          label="Search staff"
          placeholder="Name or email"
          leading={<Search aria-hidden />}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          wrapperClassName="min-w-48 flex-1 sm:max-w-sm"
        />
        <Switch
          checked={showInactive}
          onCheckedChange={setShowInactive}
          label={`Show deactivated (${inactiveCount})`}
          className="pb-2"
        />
      </div>

      {staff.isPending ? (
        <div className="flex flex-col gap-3">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : staff.isError ? (
        <EmptyState
          title="Couldn’t load the team"
          description={getErrorMessage(staff.error)}
          action={
            <Button variant="outline" onClick={() => void staff.refetch()}>
              Try again
            </Button>
          }
        />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<UsersRound />}
          title={search ? 'Nobody matches' : 'No staff yet'}
          description={
            search ? 'Try another name or email.' : 'Add your managers, waiters and chefs.'
          }
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section
              key={g.role}
              aria-labelledby={`group-${g.role}`}
              className="rounded-2xl border border-line bg-card shadow-card"
            >
              <h2
                id={`group-${g.role}`}
                className="flex items-center gap-2 border-b border-line px-4 py-3 font-heading text-base font-semibold"
              >
                {ROLE_GROUP[g.role]}
                <span className="text-sm font-normal text-muted">{g.members.length}</span>
              </h2>
              <ul className="divide-y divide-line">
                {g.members.map((m) => {
                  const editable = canManage(m);
                  const items: MenuItem[] = [
                    { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(m) },
                    ...(m.isActive && m.userId !== me?.id
                      ? [
                          {
                            label: 'Reset password',
                            icon: <KeyRound />,
                            onSelect: () => void resetPassword(m),
                          },
                        ]
                      : []),
                    m.isActive
                      ? {
                          label: 'Deactivate',
                          icon: <Power />,
                          danger: true,
                          onSelect: () => void setActive(m, false),
                        }
                      : {
                          label: 'Activate',
                          icon: <UserCheck />,
                          onSelect: () => void setActive(m, true),
                        },
                  ];
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                      <Avatar name={m.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                          <span className="truncate">{m.name}</span>
                          {m.userId === me?.id && <Badge tone="brand">You</Badge>}
                          {!m.isActive && <Badge>Deactivated</Badge>}
                          {m.isActive && m.mustChangePassword && (
                            <Badge tone="warning">Not signed in yet</Badge>
                          )}
                        </p>
                        <p className="truncate text-sm text-muted">
                          {m.email}
                          {m.phone ? ` · ${m.phone}` : ''}
                        </p>
                      </div>
                      <p className="hidden shrink-0 text-right text-xs text-muted sm:block">
                        {m.lastLoginAt
                          ? `Last seen ${formatRelative(m.lastLoginAt)}`
                          : `Added ${formatRelative(m.joinedAt)}`}
                      </p>
                      {editable ? (
                        <Menu
                          label={`${m.name} options`}
                          trigger={<MoreHorizontal />}
                          triggerProps={{ variant: 'ghost', size: 'icon', className: 'size-9' }}
                          items={items}
                        />
                      ) : (
                        <span className="size-9 shrink-0" aria-hidden />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {staff.isSuccess && <WaiterPerformance restaurantId={restaurantId} waiters={waiters} />}

      <StaffModal
        open={editing !== undefined}
        member={editing ?? null}
        roles={assignable}
        busy={save.isPending}
        onClose={() => setEditing(undefined)}
        onSubmit={(v) => save.mutate(v)}
        canEditEmail={canEditEmail}
      />
      {temp && (
        <TempPasswordModal
          open
          onClose={() => setTemp(null)}
          title={temp.title}
          name={temp.name}
          email={temp.email}
          password={temp.password}
          loginUrl={detail.data ? staffLoginUrl(detail.data.slug) : undefined}
        />
      )}
      <p className="sr-only" aria-live="polite">
        {staff.isSuccess && `${plural(visible.length, 'staff member')} shown`}
      </p>
    </>
  );
}
