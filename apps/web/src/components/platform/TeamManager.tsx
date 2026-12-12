'use client';

import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, MoreHorizontal, Pencil, Plus, Power, Search, UserCheck } from 'lucide-react';
import type {
  PaginationMeta,
  PlatformRole,
  PlatformUserDto,
  PlatformUserWithTempPassword,
} from '@scanzaa/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Input';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { Select } from '@/components/ui/Select';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { apiGetPage, apiPatch, apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatRelative } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { PLATFORM_ROLE_LABEL } from '@/lib/session';
import { toast } from '@/lib/toast';
import { platformRoleTone } from './labels';
import { TeamMemberModal, type TeamMemberSubmit } from './TeamMemberModal';
import { TempPasswordModal } from './TempPasswordModal';

const PAGE_SIZE = 20;
const usersKey = ['platform', 'users'] as const;

type Filters = { search: string; role: '' | PlatformRole; status: '' | 'active' | 'inactive' };

/** /dashboard/team — Super Admin manages Admins and Sales Executives (SCANZAA.md Prompt 15). */
export function TeamManager() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Filters>({ search: '', role: '', status: '' });
  const search = useDebouncedValue(filters.search.trim());
  const [editing, setEditing] = useState<PlatformUserDto | null | undefined>(undefined); // undefined = closed
  const [temp, setTemp] = useState<{ title: string; result: PlatformUserWithTempPassword } | null>(
    null,
  );

  const params = {
    page,
    limit: PAGE_SIZE,
    ...(search ? { search } : {}),
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.status ? { isActive: filters.status === 'active' } : {}),
  };
  const list = useQuery({
    queryKey: [...usersKey, params],
    queryFn: () => apiGetPage<PlatformUserDto>('/platform/users', { params }),
    placeholderData: keepPreviousData,
  });

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const refresh = () => qc.invalidateQueries({ queryKey: usersKey });

  const save = async (data: TeamMemberSubmit) => {
    try {
      if (data.mode === 'create') {
        const result = await apiPost<PlatformUserWithTempPassword>('/platform/users', data.values);
        toast.success(`${result.user.name} added`);
        setEditing(undefined);
        setTemp({ title: 'Member added', result });
      } else if (editing) {
        await apiPatch<PlatformUserDto>(`/platform/users/${editing.id}`, data.values);
        toast.success('Changes saved');
        setEditing(undefined);
      }
      void refresh();
    } catch (err) {
      toast.error(err);
    }
  };

  const setActive = useMutation({
    mutationFn: (v: { user: PlatformUserDto; isActive: boolean }) =>
      apiPatch<PlatformUserDto>(`/platform/users/${v.user.id}`, { isActive: v.isActive }),
    onSuccess: (u) => {
      toast.success(u.isActive ? `${u.name} can sign in again` : `${u.name} deactivated`);
      void refresh();
    },
    onError: (err) => toast.error(err),
  });

  const resetPassword = useMutation({
    mutationFn: (u: PlatformUserDto) =>
      apiPost<PlatformUserWithTempPassword>(`/platform/users/${u.id}/reset-password`),
    onSuccess: (result) => {
      toast.success('Password reset');
      setTemp({ title: 'Password reset', result });
      void refresh();
    },
    onError: (err) => toast.error(err),
  });

  const actionsFor = (u: PlatformUserDto): MenuItem[] => {
    const isSelf = u.id === me?.id;
    const items: MenuItem[] = [{ label: 'Edit', icon: <Pencil />, onSelect: () => setEditing(u) }];
    if (isSelf) return items;
    items.push({
      label: 'Reset password',
      icon: <KeyRound />,
      onSelect: async () => {
        const ok = await confirm({
          title: `Reset ${u.name}’s password?`,
          description:
            'Their current password stops working and they are signed out everywhere. You’ll get a temporary password to send them.',
          confirmLabel: 'Reset password',
        });
        if (ok) resetPassword.mutate(u);
      },
    });
    items.push(
      u.isActive
        ? {
            label: 'Deactivate',
            icon: <Power />,
            danger: true,
            onSelect: async () => {
              const ok = await confirm({
                title: `Deactivate ${u.name}?`,
                description:
                  'They are signed out and can’t log in until you activate them again. Their leads and history stay.',
                confirmLabel: 'Deactivate',
                danger: true,
              });
              if (ok) setActive.mutate({ user: u, isActive: false });
            },
          }
        : {
            label: 'Activate',
            icon: <UserCheck />,
            onSelect: () => setActive.mutate({ user: u, isActive: true }),
          },
    );
    return items;
  };

  const columns: DataTableColumn<PlatformUserDto>[] = [
    {
      id: 'name',
      header: 'Member',
      cell: (u) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">
            {u.name}
            {u.id === me?.id && (
              <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>
            )}
          </p>
          <p className="truncate text-xs text-muted">{u.email}</p>
        </div>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      cell: (u) => (
        <Badge tone={platformRoleTone[u.platformRole]}>{PLATFORM_ROLE_LABEL[u.platformRole]}</Badge>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (u) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={u.isActive ? 'success' : 'neutral'} dot>
            {u.isActive ? 'Active' : 'Inactive'}
          </Badge>
          {u.isActive && u.mustChangePassword && (
            <span className="text-xs text-muted">Hasn’t set a password yet</span>
          )}
        </div>
      ),
    },
    {
      id: 'lastLogin',
      header: 'Last login',
      hideOnMobile: true,
      cell: (u) =>
        u.lastLoginAt ? (
          <time dateTime={u.lastLoginAt} className="text-sm text-slate-700">
            {formatRelative(u.lastLoginAt)}
          </time>
        ) : (
          <span className="text-sm text-muted">Never</span>
        ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (u) => (
        <Menu
          label={`Actions for ${u.name}`}
          trigger={<MoreHorizontal />}
          triggerProps={{ size: 'icon', className: 'size-9' }}
          items={actionsFor(u)}
        />
      ),
    },
  ];

  const meta: PaginationMeta | undefined = list.data?.meta;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Admins & sales"
          description="Who can sign in to the Scanzaa platform dashboard."
        />
        <Button leftIcon={<Plus />} onClick={() => setEditing(null)}>
          Add member
        </Button>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
        <Input
          aria-label="Search by name or email"
          placeholder="Search by name or email"
          leading={<Search />}
          value={filters.search}
          onChange={(e) => setFilter('search', e.target.value)}
        />
        <Select
          aria-label="Role"
          value={filters.role}
          onChange={(e) => setFilter('role', e.target.value as Filters['role'])}
          options={[
            { value: '', label: 'All roles' },
            { value: 'SUPER_ADMIN', label: 'Super Admin' },
            { value: 'ADMIN', label: 'Admin' },
            { value: 'SALES_EXECUTIVE', label: 'Sales Executive' },
          ]}
        />
        <Select
          aria-label="Status"
          value={filters.status}
          onChange={(e) => setFilter('status', e.target.value as Filters['status'])}
          options={[
            { value: '', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
        />
      </div>

      <DataTable
        caption="Platform team"
        data={list.data?.data ?? []}
        columns={columns}
        getRowId={(u) => u.id}
        loading={list.isPending}
        empty={
          list.isError ? 'Couldn’t load the team. Try again.' : 'No one matches these filters.'
        }
        pagination={
          meta ? { page, pageSize: PAGE_SIZE, total: meta.total, onPageChange: setPage } : undefined
        }
      />

      <TeamMemberModal
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        member={editing ?? null}
        isSelf={editing?.id === me?.id}
        onSubmit={save}
      />
      {temp && (
        <TempPasswordModal
          open
          onClose={() => setTemp(null)}
          title={temp.title}
          name={temp.result.user.name}
          email={temp.result.user.email}
          password={temp.result.tempPassword}
        />
      )}
    </>
  );
}
