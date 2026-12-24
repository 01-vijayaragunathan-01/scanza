'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type DragEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightLeft,
  ExternalLink,
  MoreHorizontal,
  Phone,
  Plus,
  Rocket,
  Search,
  ClipboardList,
} from 'lucide-react';
import {
  can,
  Permission,
  type LeadAssigneeDto,
  type LeadConversionPrefill,
  type LeadDto,
  type LeadStatus,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Menu } from '@/components/ui/Menu';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiGet, apiGetPage, apiPatch, apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks';
import { toast } from '@/lib/toast';
import { LEAD_STATUSES, leadStatusMeta, requestStageMeta } from './labels';
import { LeadForm, toCreateInput, toUpdateInput } from './LeadForm';
import { saveLeadPrefill } from './leadPrefill';

const leadsKey = ['leads'] as const;
/** The board shows every matching lead; past this many, narrow it with search or the assignee filter. */
const MAX_PAGES = 5;

async function fetchAllLeads(
  params: Record<string, string>,
): Promise<{ leads: LeadDto[]; truncated: boolean }> {
  const leads: LeadDto[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await apiGetPage<LeadDto>('/leads', { params: { ...params, page, limit: 100 } });
    leads.push(...res.data);
    if (page >= res.meta.totalPages) return { leads, truncated: false };
  }
  return { leads, truncated: true };
}

/**
 * /dashboard/leads — kanban by stage (SCANZAA.md Prompt 15). Drag a card to another column, or use its
 * "Move to" menu (keyboard and touch). Admins see every lead and can convert one into a website.
 */
export function LeadsBoard() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const role = user?.platformRole;
  const isAdmin = role === 'SUPER_ADMIN' || role === 'ADMIN';
  const canConvert = can(role, Permission.RESTAURANT_CREATE_DELETE);

  const [searchText, setSearchText] = useState('');
  const [assignee, setAssignee] = useState('');
  const search = useDebouncedValue(searchText.trim());
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<LeadStatus | null>(null);

  const params: Record<string, string> = {
    ...(search ? { search } : {}),
    ...(assignee ? { assignedToId: assignee } : {}),
  };
  const queryKey = [...leadsKey, 'board', params];
  const board = useQuery({ queryKey, queryFn: () => fetchAllLeads(params) });
  const assignees = useQuery({
    queryKey: [...leadsKey, 'assignees'],
    queryFn: () => apiGet<LeadAssigneeDto[]>('/leads/assignees'),
    enabled: isAdmin,
    staleTime: 5 * 60_000,
  });

  const leads = board.data?.leads ?? [];
  const openLead = leads.find((l) => l.id === openId) ?? null;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: leadsKey });
    void qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
  };

  // Optimistic stage change: the card moves at once and snaps back if the API refuses.
  const move = useMutation({
    mutationFn: (v: { lead: LeadDto; status: LeadStatus }) =>
      apiPatch<LeadDto>(`/leads/${v.lead.id}`, { status: v.status }),
    onMutate: async ({ lead, status }) => {
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<{ leads: LeadDto[]; truncated: boolean }>(queryKey);
      qc.setQueryData<{ leads: LeadDto[]; truncated: boolean }>(queryKey, (d) =>
        d ? { ...d, leads: d.leads.map((l) => (l.id === lead.id ? { ...l, status } : l)) } : d,
      );
      return { previous };
    },
    onSuccess: (_l, { lead, status }) =>
      toast.success(`${lead.restaurantName} moved to ${leadStatusMeta[status].label}`),
    onError: (err, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKey, ctx.previous);
      toast.error(err);
    },
    onSettled: refresh,
  });
  const moveTo = (lead: LeadDto, status: LeadStatus) => {
    if (lead.status !== status) move.mutate({ lead, status });
  };

  const convert = useMutation({
    mutationFn: (lead: LeadDto) => apiPost<LeadConversionPrefill>(`/leads/${lead.id}/convert`),
    onSuccess: (prefill) => {
      saveLeadPrefill(prefill);
      toast.success('Opening the website wizard');
      router.push(`/dashboard/restaurants/new?lead=${encodeURIComponent(prefill.leadId)}`);
    },
    onError: (err) => toast.error(err),
  });

  const onDrop = (e: DragEvent, status: LeadStatus) => {
    e.preventDefault();
    setDropTarget(null);
    const lead = leads.find((l) => l.id === e.dataTransfer.getData('text/plain'));
    if (lead) moveTo(lead, status);
    setDragId(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Leads"
          description={
            isAdmin
              ? 'Every lead, by stage. Drag a card to move it.'
              : 'Your leads, by stage. Drag a card to move it.'
          }
        />
        <Button leftIcon={<Plus />} onClick={() => setCreating(true)}>
          New lead
        </Button>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input
          aria-label="Search leads"
          placeholder="Search name, contact, phone or city"
          leading={<Search />}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          wrapperClassName="sm:flex-1"
        />
        {isAdmin && (
          <Select
            aria-label="Sales executive"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            options={[
              { value: '', label: 'All sales executives' },
              ...(assignees.data ?? []).map((a) => ({ value: a.id, label: a.name })),
            ]}
            wrapperClassName="sm:w-60"
          />
        )}
      </div>

      {board.data?.truncated && (
        <p
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
          role="status"
        >
          Showing the {leads.length} most recent leads. Search or filter to find older ones.
        </p>
      )}
      {board.isError && (
        <p
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300"
          role="alert"
        >
          Couldn’t load leads.{' '}
          <Button variant="ghost" size="sm" onClick={() => void board.refetch()}>
            Try again
          </Button>
        </p>
      )}

      {/* Columns scroll sideways on small screens. */}
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <div className="grid auto-cols-[minmax(13rem,1fr)] grid-flow-col gap-4">
          {LEAD_STATUSES.map((status) => {
            const column = leads.filter((l) => l.status === status);
            const meta = leadStatusMeta[status];
            return (
              <section
                key={status}
                aria-labelledby={`col-${status}`}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropTarget(status);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                    setDropTarget(null);
                }}
                onDrop={(e) => onDrop(e, status)}
                className={cn(
                  'flex min-h-64 flex-col rounded-2xl border bg-surface p-3 transition-colors',
                  dropTarget === status
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
                    : 'border-line',
                )}
              >
                <header className="mb-3 flex items-center justify-between gap-2 px-1">
                  <h2
                    id={`col-${status}`}
                    className="flex items-center gap-2 text-sm font-semibold text-ink"
                  >
                    <Badge tone={meta.tone} dot>
                      {meta.label}
                    </Badge>
                  </h2>
                  <span
                    className="text-xs tabular-nums text-muted"
                    aria-label={`${column.length} leads`}
                  >
                    {board.isPending ? '' : column.length}
                  </span>
                </header>
                <ul className="flex flex-1 flex-col gap-2">
                  {board.isPending
                    ? Array.from({ length: 2 }, (_, i) => (
                        <li key={i}>
                          <Skeleton className="h-24 rounded-xl" />
                        </li>
                      ))
                    : column.map((lead) => (
                        <li
                          key={lead.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', lead.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDragId(lead.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setDropTarget(null);
                          }}
                          className={cn(
                            'group cursor-grab rounded-xl border border-line bg-card p-3 shadow-card active:cursor-grabbing',
                            dragId === lead.id && 'opacity-50',
                          )}
                        >
                          <div className="flex items-start gap-1">
                            <button
                              type="button"
                              onClick={() => setOpenId(lead.id)}
                              className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                            >
                              <span className="block truncate font-medium text-ink">
                                {lead.restaurantName}
                              </span>
                              <span className="block truncate text-sm text-muted">
                                {lead.contactName}
                                {lead.city ? ` · ${lead.city}` : ''}
                              </span>
                              {lead.requestStage && (
                                <Badge
                                  tone={requestStageMeta[lead.requestStage].tone}
                                  className="mt-1.5"
                                >
                                  {requestStageMeta[lead.requestStage].label}
                                </Badge>
                              )}
                            </button>
                            <Menu
                              label={`Move ${lead.restaurantName}`}
                              trigger={<MoreHorizontal />}
                              triggerProps={{
                                size: 'icon',
                                className: '-mr-1.5 -mt-1 size-8 [&_svg]:size-4',
                              }}
                              header={
                                <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                                  <ArrowRightLeft className="size-3.5" aria-hidden /> Move to
                                </p>
                              }
                              items={LEAD_STATUSES.filter((s) => s !== lead.status).map((s) => ({
                                label: leadStatusMeta[s].label,
                                onSelect: () => moveTo(lead, s),
                              }))}
                            />
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                            {isAdmin && <span className="truncate">{lead.assignedTo.name}</span>}
                            <time dateTime={lead.updatedAt}>{formatRelative(lead.updatedAt)}</time>
                            {lead.restaurant && <Badge tone="success">Website created</Badge>}
                          </div>
                        </li>
                      ))}
                  {!board.isPending && column.length === 0 && (
                    <li className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                      {dragId ? 'Drop here' : meta.hint}
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      {/* New lead */}
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New lead"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" form="new-lead-form" loading={saving}>
              Add lead
            </Button>
          </>
        }
      >
        {creating && (
          <LeadForm
            id="new-lead-form"
            lead={null}
            canAssign={isAdmin}
            assignees={assignees.data ?? []}
            onSubmit={async (values) => {
              setSaving(true);
              try {
                const lead = await apiPost<LeadDto>('/leads', toCreateInput(values));
                toast.success(`${lead.restaurantName} added`);
                setCreating(false);
                refresh();
              } catch (err) {
                toast.error(err);
              } finally {
                setSaving(false);
              }
            }}
          />
        )}
      </Modal>

      {/* Lead detail */}
      <Drawer
        open={openLead !== null}
        onClose={() => setOpenId(null)}
        title={openLead?.restaurantName ?? ''}
        description={
          openLead
            ? `Added ${formatRelative(openLead.createdAt)} · updated ${formatRelative(openLead.updatedAt)}`
            : undefined
        }
        size="lg"
        footer={
          openLead && (
            <>
              <Button asChild variant="outline" leftIcon={<ClipboardList />}>
                <Link href={`/dashboard/leads/${openLead.id}`}>Website request</Link>
              </Button>
              {openLead.restaurant ? (
                <Button asChild variant="outline" leftIcon={<ExternalLink />}>
                  <Link href={isAdmin ? `/r/${openLead.restaurant.id}` : '/dashboard/restaurants'}>
                    {isAdmin ? 'Open restaurant' : 'See restaurant'}
                  </Link>
                </Button>
              ) : (
                canConvert && (
                  <Button
                    variant="outline"
                    leftIcon={<Rocket />}
                    loading={convert.isPending}
                    onClick={() => convert.mutate(openLead)}
                  >
                    Convert to website
                  </Button>
                )
              )}
              <Button type="submit" form="lead-form" loading={saving}>
                Save changes
              </Button>
            </>
          )
        }
      >
        {openLead && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={leadStatusMeta[openLead.status].tone} dot>
                {leadStatusMeta[openLead.status].label}
              </Badge>
              <Button asChild variant="ghost" size="sm" leftIcon={<Phone />}>
                <a href={`tel:${openLead.phone.replace(/[^\d+]/g, '')}`}>Call {openLead.phone}</a>
              </Button>
            </div>
            <LeadForm
              id="lead-form"
              lead={openLead}
              canAssign={isAdmin}
              assignees={assignees.data ?? []}
              onSubmit={async (values) => {
                setSaving(true);
                try {
                  await apiPatch<LeadDto>(`/leads/${openLead.id}`, toUpdateInput(values, isAdmin));
                  toast.success('Lead saved');
                  refresh();
                } catch (err) {
                  toast.error(err);
                } finally {
                  setSaving(false);
                }
              }}
            />
          </div>
        )}
      </Drawer>
    </>
  );
}
