'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Hammer,
  ImageIcon,
  Paperclip,
  Phone,
  Rocket,
  Send,
} from 'lucide-react';
import {
  LEAD_FILE_MAX_BYTES,
  MAX_REQUEST_FILES,
  Permission,
  type LeadConversionPrefill,
  type LeadDto,
  type LeadNoteDto,
  type WebsiteBrief,
  type WebsiteRequestDto,
} from '@scanzaa/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { SkeletonText } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { Textarea } from '@/components/ui/Textarea';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth';
import { formatRelative } from '@/lib/format';
import { PLATFORM_ROLE_LABEL } from '@/lib/session';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/cn';
import { leadStatusMeta, requestStageMeta } from './labels';
import { saveLeadPrefill } from './leadPrefill';

const keys = {
  lead: (id: string) => ['leads', id] as const,
  request: (id: string) => ['leads', id, 'request'] as const,
  notes: (id: string) => ['leads', id, 'notes'] as const,
};

/**
 * One lead (SCANZAA.md Prompt 35). The Sales Executive fills in what the restaurant wants and sends it to the
 * Scanzaa team; the team picks it up and creates the website from it. The notes thread is how they talk.
 */
export function LeadWorkspace({ leadId }: { leadId: string }) {
  const qc = useQueryClient();
  const isTeam = usePermission(Permission.RESTAURANT_CREATE_DELETE);
  const lead = useQuery({
    queryKey: keys.lead(leadId),
    queryFn: () => apiGet<LeadDto>(`/leads/${leadId}`),
  });
  const request = useQuery({
    queryKey: keys.request(leadId),
    queryFn: () => apiGet<WebsiteRequestDto>(`/leads/${leadId}/request`),
  });

  if (lead.isError || request.isError) {
    return (
      <div className="rounded-2xl border border-line bg-card">
        <EmptyState
          title="Couldn’t open this lead"
          description="It may not exist, or it belongs to another sales executive."
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard/leads">Back to leads</Link>
            </Button>
          }
        />
      </div>
    );
  }
  if (!lead.data || !request.data) {
    return (
      <div className="rounded-2xl border border-line bg-card p-6">
        <SkeletonText lines={8} />
      </div>
    );
  }

  const l = lead.data;
  const r = request.data;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['leads'] });
    void qc.invalidateQueries({ queryKey: ['platform'] });
  };
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button asChild variant="ghost" size="sm" leftIcon={<ArrowLeft />} className="-ml-2">
          <Link href={isTeam ? '/dashboard/requests' : '/dashboard/leads'}>
            {isTeam ? 'Website requests' : 'Leads'}
          </Link>
        </Button>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-heading text-3xl text-ink sm:text-4xl">{l.restaurantName}</h1>
            <p className="mt-1 text-sm text-muted">
              {l.contactName}
              {l.city ? ` · ${l.city}` : ''} · Sales: {l.assignedTo.name}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone={requestStageMeta[r.stage].tone} dot>
                {requestStageMeta[r.stage].label}
              </Badge>
              <Badge tone={leadStatusMeta[l.status].tone}>
                Lead: {leadStatusMeta[l.status].label}
              </Badge>
              <Button asChild variant="ghost" size="sm" leftIcon={<Phone />}>
                <a href={`tel:${l.phone.replace(/[^\d+]/g, '')}`}>{l.phone}</a>
              </Button>
            </div>
          </div>
          <StageActions lead={l} request={r} isTeam={isTeam} onChange={refresh} />
        </div>
        <p className="mt-3 text-sm text-muted">{stageHelp(r, isTeam)}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <RequestForm
          key={r.updatedAt ?? 'new'}
          leadId={leadId}
          request={r}
          locked={r.restaurant !== null || (r.status === 'IN_SETUP' && !isTeam)}
          onSaved={refresh}
        />
        <Notes leadId={leadId} />
      </div>
    </div>
  );
}

function stageHelp(r: WebsiteRequestDto, isTeam: boolean): string {
  switch (r.stage) {
    case 'DRAFT':
      return isTeam
        ? 'The sales executive hasn’t sent this to the team yet.'
        : 'Fill in what the restaurant wants, add their logo and menu, then send it to the Scanzaa team.';
    case 'SUBMITTED':
      return isTeam
        ? 'Waiting for someone on the team. Start setup to let the sales executive know you have it.'
        : 'Sent. You can still change it until the team starts setup; after that, write a note.';
    case 'IN_SETUP':
      return r.pickedUpBy
        ? `${r.pickedUpBy.name} is setting it up${r.pickedUpAt ? ` (since ${formatRelative(r.pickedUpAt)})` : ''}.`
        : 'The team is setting it up.';
    case 'LIVE':
      return 'The website is live.';
  }
}

function StageActions({
  lead,
  request,
  isTeam,
  onChange,
}: {
  lead: LeadDto;
  request: WebsiteRequestDto;
  isTeam: boolean;
  onChange: () => void;
}) {
  const router = useRouter();
  const submit = useMutation({
    mutationFn: () => apiPost<WebsiteRequestDto>(`/leads/${lead.id}/request/submit`),
    onSuccess: () => {
      toast.success('Sent to the Scanzaa team');
      onChange();
    },
    onError: (e) => toast.error(e),
  });
  const start = useMutation({
    mutationFn: () => apiPost<WebsiteRequestDto>(`/leads/${lead.id}/request/start`),
    onSuccess: () => {
      toast.success('Setup started: the sales executive can see it');
      onChange();
    },
    onError: (e) => toast.error(e),
  });
  const create = useMutation({
    mutationFn: () => apiPost<LeadConversionPrefill>(`/leads/${lead.id}/convert`),
    onSuccess: (prefill) => {
      saveLeadPrefill(prefill);
      router.push(`/dashboard/restaurants/new?lead=${encodeURIComponent(prefill.leadId)}`);
    },
    onError: (e) => toast.error(e),
  });

  const site = request.restaurant;
  return (
    <div className="flex flex-wrap gap-2">
      {site && (
        <>
          <Button asChild variant="outline" leftIcon={<ExternalLink />}>
            <a href={site.siteUrl} target="_blank" rel="noreferrer">
              Open website
            </a>
          </Button>
          {isTeam && (
            <Button asChild variant="outline">
              <Link href={`/r/${site.id}`}>Restaurant dashboard</Link>
            </Button>
          )}
        </>
      )}
      {!site && request.status === 'DRAFT' && (
        <Button
          leftIcon={<Send />}
          loading={submit.isPending}
          disabled={request.updatedAt === null}
          title={request.updatedAt === null ? 'Save the request first' : undefined}
          onClick={() => submit.mutate()}
        >
          Send to Scanzaa team
        </Button>
      )}
      {!site && isTeam && request.status === 'SUBMITTED' && (
        <Button
          variant="outline"
          leftIcon={<Hammer />}
          loading={start.isPending}
          onClick={() => start.mutate()}
        >
          Start setup
        </Button>
      )}
      {!site && isTeam && request.status !== 'DRAFT' && (
        <Button leftIcon={<Rocket />} loading={create.isPending} onClick={() => create.mutate()}>
          Create website
        </Button>
      )}
    </div>
  );
}

// ---------- the request form ----------

const COUNTS = [
  ['managers', 'Managers'],
  ['cashiers', 'Cashiers'],
  ['waiters', 'Waiters'],
  ['chefs', 'Chefs'],
] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-5 first:border-0 first:pt-0">
      <div>
        <h2 className="font-semibold text-ink">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function RequestForm({
  leadId,
  request,
  locked,
  onSaved,
}: {
  leadId: string;
  request: WebsiteRequestDto;
  locked: boolean;
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const [brief, setBrief] = useState<WebsiteBrief>(request.brief);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const set = <K extends keyof WebsiteBrief>(k: K, v: WebsiteBrief[K]) => {
    setBrief((b) => ({ ...b, [k]: v }));
    setDirty(true);
  };

  const save = useMutation({
    mutationFn: () => apiPut<WebsiteRequestDto>(`/leads/${leadId}/request`, { brief }),
    onSuccess: (r) => {
      qc.setQueryData(['leads', leadId, 'request'], r);
      setDirty(false);
      toast.success('Request saved');
      onSaved();
    },
    onError: (e) => toast.error(e),
  });

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (dirty) {
      toast.error('Save your changes before adding files');
      return;
    }
    setUploading(true);
    try {
      let latest: WebsiteRequestDto | null = null;
      for (const file of Array.from(files)) {
        if (file.size > LEAD_FILE_MAX_BYTES) {
          toast.error(`${file.name} is over 10 MB`);
          continue;
        }
        const body = new FormData();
        body.append('file', file);
        latest = await apiPost<WebsiteRequestDto>(`/leads/${leadId}/files`, body, {
          timeout: 120_000,
        });
      }
      if (latest) {
        qc.setQueryData(['leads', leadId, 'request'], latest);
        setBrief(latest.brief);
        toast.success('Files added');
        onSaved();
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const removeFile = (url: string) =>
    set(
      'files',
      brief.files.filter((f) => f.url !== url),
    );

  return (
    <form
      className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <fieldset disabled={locked} className="contents">
        <Section title="The restaurant">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="rq-cuisine" label="Cuisine" hint="e.g. Biryani, Arabian, Chinese">
              <Input
                id="rq-cuisine"
                value={brief.cuisine}
                maxLength={120}
                onChange={(e) => set('cuisine', e.target.value)}
              />
            </Field>
            <Field id="rq-tables" label="Number of tables">
              <Input
                id="rq-tables"
                type="number"
                inputMode="numeric"
                min={0}
                max={500}
                value={brief.tables}
                onChange={(e) => set('tables', clampInt(e.target.value, 500))}
              />
            </Field>
          </div>
          <Field id="rq-address" label="Full address">
            <Textarea
              id="rq-address"
              rows={2}
              value={brief.address}
              maxLength={300}
              onChange={(e) => set('address', e.target.value)}
            />
          </Field>
        </Section>

        <Section title="How guests order" hint="Turn on everything the restaurant wants.">
          <div className="flex flex-col gap-3">
            <Switch
              label="QR code at the table"
              description="Guests scan and order from their phone"
              checked={brief.ordering.qr}
              disabled={locked}
              onCheckedChange={(v) => set('ordering', { ...brief.ordering, qr: v })}
            />
            <Switch
              label="Waiter takes orders"
              description="On the waiter’s phone"
              checked={brief.ordering.waiter}
              disabled={locked}
              onCheckedChange={(v) => set('ordering', { ...brief.ordering, waiter: v })}
            />
            <Switch
              label="Self-order kiosk"
              description="A tablet at the counter"
              checked={brief.ordering.kiosk}
              disabled={locked}
              onCheckedChange={(v) => set('ordering', { ...brief.ordering, kiosk: v })}
            />
          </div>
        </Section>

        <Section
          title="Staff"
          hint="How many of each. The owner is the lead’s contact; send names and emails as a note."
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {COUNTS.map(([k, label]) => (
              <Field key={k} id={`rq-${k}`} label={label}>
                <Input
                  id={`rq-${k}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={200}
                  value={brief.staff[k]}
                  onChange={(e) =>
                    set('staff', { ...brief.staff, [k]: clampInt(e.target.value, 200) })
                  }
                />
              </Field>
            ))}
          </div>
        </Section>

        <Section title="Look and offers">
          <Field id="rq-style" label="Look and colours" hint="Colours, mood, websites they like">
            <Textarea
              id="rq-style"
              rows={3}
              value={brief.style}
              maxLength={500}
              onChange={(e) => set('style', e.target.value)}
            />
          </Field>
          <Field id="rq-offers" label="Offers and combos" hint="What they run, and when">
            <Textarea
              id="rq-offers"
              rows={3}
              value={brief.offers}
              maxLength={500}
              onChange={(e) => set('offers', e.target.value)}
            />
          </Field>
          <Field id="rq-notes" label="Anything else the team should know">
            <Textarea
              id="rq-notes"
              rows={4}
              value={brief.notes}
              maxLength={2000}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>
        </Section>

        <Section
          title="Files"
          hint={`Logo, menu (PDF or photos), dish photos. PDF, JPG, PNG or WebP, up to 10 MB each, ${MAX_REQUEST_FILES} in all.`}
        >
          {brief.files.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {brief.files.map((f) => (
                <li
                  key={f.url}
                  className="flex items-center gap-3 rounded-xl border border-line px-3 py-2"
                >
                  {f.kind === 'pdf' ? (
                    <FileText className="size-5 shrink-0 text-muted" aria-hidden />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={f.url}
                      alt=""
                      className="size-10 shrink-0 rounded-md object-cover"
                      loading="lazy"
                    />
                  )}
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate text-sm text-ink underline-offset-2 hover:underline"
                  >
                    {f.name}
                  </a>
                  {!locked && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeFile(f.url)}
                      aria-label={`Remove ${f.name}`}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!locked && (
            <div>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="sr-only"
                id="rq-files"
                onChange={(e) => void upload(e.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                leftIcon={brief.files.length ? <Paperclip /> : <ImageIcon />}
                loading={uploading}
                disabled={brief.files.length >= MAX_REQUEST_FILES}
                onClick={() => fileInput.current?.click()}
              >
                Add files
              </Button>
            </div>
          )}
        </Section>
      </fieldset>

      {!locked && (
        <div className="flex items-center justify-end gap-3 border-t border-line pt-5">
          {dirty && <span className="text-sm text-muted">Unsaved changes</span>}
          <Button
            type="submit"
            loading={save.isPending}
            disabled={!dirty && request.updatedAt !== null}
          >
            Save request
          </Button>
        </div>
      )}
    </form>
  );
}

const clampInt = (v: string, max: number) => Math.min(max, Math.max(0, Math.trunc(Number(v) || 0)));

// ---------- notes ----------

function Notes({ leadId }: { leadId: string }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [body, setBody] = useState('');
  const notes = useQuery({
    queryKey: keys.notes(leadId),
    queryFn: () => apiGet<LeadNoteDto[]>(`/leads/${leadId}/notes`),
    refetchInterval: 30_000,
  });
  const add = useMutation({
    mutationFn: () => apiPost<LeadNoteDto>(`/leads/${leadId}/notes`, { body }),
    onSuccess: (n) => {
      qc.setQueryData<LeadNoteDto[]>(keys.notes(leadId), (d) => [...(d ?? []), n]);
      setBody('');
    },
    onError: (e) => toast.error(e),
  });
  const end = useRef<HTMLLIElement>(null);
  const count = notes.data?.length ?? 0;
  useEffect(() => {
    if (count) end.current?.scrollIntoView({ block: 'nearest' });
  }, [count]);

  return (
    <section
      aria-labelledby="notes-title"
      className="flex flex-col rounded-2xl border border-line bg-card shadow-card lg:sticky lg:top-20"
    >
      <div className="border-b border-line px-5 py-4">
        <h2 id="notes-title" className="font-semibold text-ink">
          Notes
        </h2>
        <p className="text-sm text-muted">Between the sales executive and the Scanzaa team</p>
      </div>
      <ul
        className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto px-5 py-4"
        aria-live="polite"
      >
        {notes.isPending ? (
          <li>
            <SkeletonText lines={3} />
          </li>
        ) : count === 0 ? (
          <li className="text-sm text-muted">No notes yet.</li>
        ) : (
          notes.data!.map((n) => {
            const mine = n.author.id === user?.id;
            return (
              <li key={n.id} className={cn('flex flex-col gap-1', mine && 'items-end')}>
                <div
                  className={cn(
                    'max-w-[90%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm',
                    mine ? 'bg-brand-600 text-white' : 'bg-ink/5 text-ink',
                  )}
                >
                  {n.body}
                </div>
                <span className="text-xs text-muted">
                  {mine ? 'You' : n.author.name}
                  {!mine && n.author.role
                    ? ` · ${PLATFORM_ROLE_LABEL[n.author.role as keyof typeof PLATFORM_ROLE_LABEL] ?? ''}`
                    : ''}{' '}
                  · {formatRelative(n.createdAt)}
                </span>
              </li>
            );
          })
        )}
        <li ref={end} aria-hidden />
      </ul>
      <form
        className="flex flex-col gap-2 border-t border-line p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) add.mutate();
        }}
      >
        <label htmlFor="note-body" className="sr-only">
          Write a note
        </label>
        <Textarea
          id="note-body"
          rows={3}
          maxLength={2000}
          placeholder="Write a note…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && body.trim()) add.mutate();
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted">Ctrl + Enter to send</span>
          <Button
            type="submit"
            size="sm"
            leftIcon={<Send />}
            loading={add.isPending}
            disabled={!body.trim()}
          >
            Send
          </Button>
        </div>
      </form>
    </section>
  );
}
