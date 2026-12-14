'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, ShieldCheck, ShieldQuestion, ShieldX, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  fssaiProblem,
  gstinProblem,
  INDIAN_STATES,
  normalizeFssai,
  normalizeGstin,
  UPLOAD_MAX_BYTES,
  type PaperWidth,
  type RestaurantBillingDto,
  type UpdateBillingSettingsInput,
} from '@scanzaa/shared';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { Textarea } from '@/components/ui/Textarea';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { toast } from '@/lib/toast';
import { uploadDocument } from '@/lib/uploads';
import { ComplianceReminder } from './ComplianceReminder';

/** Public lookups the Scanzaa team uses to verify numbers (opened in a new tab). */
const FOSCOS_URL = 'https://foscos.fssai.gov.in/';
const GST_SEARCH_URL = 'https://services.gst.gov.in/services/searchtp';

export const billingKey = (rid: string) => ['billing', rid] as const;

export const COMPLIANCE_META: Record<
  RestaurantBillingDto['complianceStatus'],
  { label: string; tone: BadgeTone; icon: typeof ShieldCheck }
> = {
  UNVERIFIED: { label: 'Not verified yet', tone: 'warning', icon: ShieldQuestion },
  VERIFIED: { label: 'Verified', tone: 'success', icon: ShieldCheck },
  REJECTED: { label: 'Rejected', tone: 'danger', icon: ShieldX },
};

type Draft = {
  legalName: string;
  billAddress: string;
  billPhone: string;
  stateCode: string;
  gstin: string;
  fssaiNumber: string;
  fssaiExpiresOn: string;
  pricesIncludeTax: boolean;
  billPrefix: string;
  billFooter: string;
  paperWidth: PaperWidth;
  gstCertUrl: string;
  fssaiCertUrl: string;
};

const toDraft = (b: RestaurantBillingDto): Draft => ({
  legalName: b.legalName ?? '',
  billAddress: b.billAddress ?? '',
  billPhone: b.billPhone ?? '',
  stateCode: b.stateCode ?? '',
  gstin: b.gstin ?? '',
  fssaiNumber: b.fssaiNumber ?? '',
  fssaiExpiresOn: b.fssaiExpiresOn ?? '',
  pricesIncludeTax: b.pricesIncludeTax,
  billPrefix: b.billPrefix ?? '',
  billFooter: b.billFooter ?? '',
  paperWidth: b.paperWidth,
  gstCertUrl: b.gstCertUrl ?? '',
  fssaiCertUrl: b.fssaiCertUrl ?? '',
});

/** Only what changed; '' becomes null (cleared). */
function diff(draft: Draft, saved: Draft): UpdateBillingSettingsInput {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(draft) as (keyof Draft)[]) {
    if (draft[k] === saved[k]) continue;
    const v = draft[k];
    out[k] = typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v;
  }
  if (typeof out.gstin === 'string') out.gstin = normalizeGstin(out.gstin);
  if (typeof out.fssaiNumber === 'string') out.fssaiNumber = normalizeFssai(out.fssaiNumber);
  return out as UpdateBillingSettingsInput;
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
      <h2 className="font-heading text-2xl text-ink">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** /r/[restaurantId]/billing/settings — Owner edits; platform admins also verify (Prompt 23). */
export function BillingSettings({
  restaurantId,
  canVerify,
}: {
  restaurantId: string;
  canVerify: boolean;
}) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: billingKey(restaurantId),
    queryFn: () => apiGet<RestaurantBillingDto>(`/restaurants/${restaurantId}/billing`),
  });
  const saved = useMemo(() => (query.data ? toDraft(query.data) : null), [query.data]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [declared, setDeclared] = useState(false);
  useEffect(() => {
    if (saved) setDraft(saved);
  }, [saved]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) =>
    setDraft((d) => (d ? { ...d, [k]: v } : d));

  const save = useMutation({
    mutationFn: (body: UpdateBillingSettingsInput) =>
      apiPatch<RestaurantBillingDto>(`/restaurants/${restaurantId}/billing`, body),
    onSuccess: (data) => {
      qc.setQueryData(billingKey(restaurantId), data);
      setDeclared(false);
      toast.success('Billing settings saved');
    },
    onError: (err) => toast.error(err),
  });

  if (query.isPending || !draft || !saved || !query.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }
  const b = query.data;
  const changes = diff(draft, saved);
  const dirty = Object.keys(changes).length > 0;
  const numbersChanged =
    ('gstin' in changes && changes.gstin !== null) ||
    ('fssaiNumber' in changes && changes.fssaiNumber !== null);

  const gstinError = draft.gstin.trim() ? gstinProblem(draft.gstin, draft.stateCode || null) : null;
  const fssaiError = draft.fssaiNumber.trim() ? fssaiProblem(draft.fssaiNumber) : null;
  const invalid = !!gstinError || !!fssaiError || (numbersChanged && !declared);
  const gstRegistered = b.restaurant.taxPercent > 0;

  return (
    <div className="space-y-5">
      <ComplianceReminder billing={b} showLink={false} />
      <CompliancePanel billing={b} canVerify={canVerify} restaurantId={restaurantId} />

      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (invalid || !dirty) return;
          save.mutate({ ...changes, ...(numbersChanged ? { declaration: true } : {}) });
        }}
      >
        <Section
          title="On the bill"
          description="Shown at the top of every bill. Empty fields use your restaurant details."
        >
          <Input
            label="Business name on bills"
            placeholder={b.restaurant.name}
            value={draft.legalName}
            onChange={(e) => set('legalName', e.target.value)}
            maxLength={120}
            hint="Your registered business name, if different from the restaurant's"
          />
          <Input
            label="Phone on bills"
            placeholder={b.restaurant.phone ?? '+91 …'}
            value={draft.billPhone}
            onChange={(e) => set('billPhone', e.target.value)}
            inputMode="tel"
          />
          <Textarea
            label="Address on bills"
            placeholder={b.restaurant.address ?? 'Street, area, city, PIN'}
            value={draft.billAddress}
            onChange={(e) => set('billAddress', e.target.value)}
            rows={2}
            maxLength={300}
            wrapperClassName="sm:col-span-2"
          />
          <Select
            label="State"
            value={draft.stateCode}
            onChange={(e) => set('stateCode', e.target.value)}
            options={[
              { value: '', label: 'Choose your state' },
              ...INDIAN_STATES.map((s) => ({ value: s.code, label: s.name })),
            ]}
            hint="Your GSTIN must be from this state"
          />
        </Section>

        <Section
          title="GST"
          description={
            gstRegistered
              ? `You charge ${b.restaurant.taxPercent}% GST (change the rate in Settings → Basics). Bills show CGST and SGST.`
              : 'You charge no GST (rate 0% in Settings → Basics), so bills show no tax lines. Leave the GSTIN empty if you are not GST-registered.'
          }
        >
          <Input
            label="GSTIN"
            placeholder="32ABCDE1234F1Z5"
            value={draft.gstin}
            onChange={(e) => set('gstin', e.target.value.toUpperCase())}
            maxLength={20}
            error={gstinError ?? undefined}
            hint={
              gstRegistered && !draft.gstin
                ? 'You charge GST, so add your GSTIN'
                : '15 characters, from your GST certificate'
            }
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex items-end pb-1">
            <Switch
              checked={draft.pricesIncludeTax}
              onCheckedChange={(v) => set('pricesIncludeTax', v)}
              label="Menu prices include GST"
              description={
                draft.pricesIncludeTax
                  ? 'GST is already inside each price; the bill shows how much of it is tax.'
                  : 'GST is added on top of the menu prices.'
              }
            />
          </div>
          <CertificateField
            label="GST certificate"
            restaurantId={restaurantId}
            url={draft.gstCertUrl}
            onChange={(url) => set('gstCertUrl', url)}
          />
        </Section>

        <Section
          title="FSSAI"
          description="Your 14-digit FSSAI licence or registration number must be printed on every food bill."
        >
          <Input
            label="FSSAI number"
            placeholder="1xxxxxxxxxxxxx"
            value={draft.fssaiNumber}
            onChange={(e) => set('fssaiNumber', e.target.value)}
            inputMode="numeric"
            maxLength={20}
            error={fssaiError ?? undefined}
            hint="From your FSSAI certificate"
            autoComplete="off"
          />
          <Input
            label="Licence valid until"
            type="date"
            value={draft.fssaiExpiresOn}
            onChange={(e) => set('fssaiExpiresOn', e.target.value)}
            hint="We remind you 30 days before it expires"
          />
          <CertificateField
            label="FSSAI certificate"
            restaurantId={restaurantId}
            url={draft.fssaiCertUrl}
            onChange={(url) => set('fssaiCertUrl', url)}
          />
        </Section>

        <Section title="Bill layout">
          <Input
            label="Bill number prefix"
            placeholder="e.g. DB"
            value={draft.billPrefix}
            onChange={(e) =>
              set('billPrefix', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
            }
            maxLength={8}
            hint="Bills are numbered PREFIX/2026-27/00001"
          />
          <Select
            label="Printer paper"
            value={draft.paperWidth}
            onChange={(e) => set('paperWidth', e.target.value as PaperWidth)}
            options={[
              { value: 'MM_80', label: '80 mm (most bill printers)' },
              { value: 'MM_58', label: '58 mm (small printers)' },
            ]}
          />
          <Input
            label="Message at the bottom"
            placeholder="Thank you! Visit again"
            value={draft.billFooter}
            onChange={(e) => set('billFooter', e.target.value)}
            maxLength={200}
            wrapperClassName="sm:col-span-2"
          />
        </Section>

        <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-2xl border border-line bg-card/95 p-4 shadow-pop backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          {numbersChanged ? (
            <label className="flex items-start gap-3 text-sm text-ink">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-brand-600"
                checked={declared}
                onChange={(e) => setDeclared(e.target.checked)}
              />
              <span>
                I confirm these numbers belong to my business and are valid. The Scanzaa team will
                check them again.
              </span>
            </label>
          ) : (
            <p className="text-sm text-muted">
              {dirty ? 'You have unsaved changes.' : 'All changes saved.'}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!dirty || save.isPending}
              onClick={() => setDraft(saved)}
            >
              Undo changes
            </Button>
            <Button type="submit" loading={save.isPending} disabled={!dirty || invalid}>
              Save
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** Verification status; platform admins verify or reject here (with the public lookups one click away). */
function CompliancePanel({
  billing: b,
  canVerify,
  restaurantId,
}: {
  billing: RestaurantBillingDto;
  canVerify: boolean;
  restaurantId: string;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const verify = useMutation({
    mutationFn: (status: 'VERIFIED' | 'REJECTED') =>
      apiPost<RestaurantBillingDto>(`/restaurants/${restaurantId}/billing/verify`, {
        status,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    onSuccess: (data) => {
      qc.setQueryData(billingKey(restaurantId), data);
      setNote('');
      toast.success(
        data.complianceStatus === 'VERIFIED' ? 'Marked as verified' : 'Marked as rejected',
      );
    },
    onError: (err) => toast.error(err),
  });
  const meta = COMPLIANCE_META[b.complianceStatus];
  const Icon = meta.icon;
  const hasNumbers = !!(b.gstin || b.fssaiNumber);
  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 size-6 shrink-0 text-brand-700 dark:text-brand-400" aria-hidden />
          <div>
            <h2 className="font-heading text-2xl text-ink">Verification</h2>
            <p className="text-sm text-muted">
              {hasNumbers
                ? 'The Scanzaa team checks your GSTIN and FSSAI number. Bills print them either way.'
                : 'Add your FSSAI number (and GSTIN if you are GST-registered) below.'}
            </p>
          </div>
        </div>
        {hasNumbers && <Badge tone={meta.tone}>{meta.label}</Badge>}
      </div>
      {(b.complianceNote || b.verifiedBy) && (
        <p className="mt-3 rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink/80">
          {b.verifiedBy && b.verifiedAt && (
            <>
              {meta.label} by {b.verifiedBy.name} on{' '}
              {new Date(b.verifiedAt).toLocaleDateString('en-IN')}.{' '}
            </>
          )}
          {b.complianceNote}
        </p>
      )}
      {canVerify && hasNumbers && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="text-sm text-muted">
            Check the numbers on the public lookups, then record the result:{' '}
            <a
              className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-400"
              href={FOSCOS_URL}
              target="_blank"
              rel="noreferrer"
            >
              FoSCoS (FSSAI) <ExternalLink className="size-3.5" aria-hidden />
            </a>{' '}
            ·{' '}
            <a
              className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-400"
              href={GST_SEARCH_URL}
              target="_blank"
              rel="noreferrer"
            >
              GST taxpayer search <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </p>
          <p className="text-sm text-ink">
            GSTIN: <strong>{b.gstin ?? '—'}</strong> · FSSAI:{' '}
            <strong>{b.fssaiNumber ?? '—'}</strong>
          </p>
          <Input
            label="Note (optional)"
            placeholder="e.g. Name and address match the certificate"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              loading={verify.isPending && verify.variables === 'VERIFIED'}
              onClick={() => verify.mutate('VERIFIED')}
            >
              Mark verified
            </Button>
            <Button
              variant="danger"
              loading={verify.isPending && verify.variables === 'REJECTED'}
              onClick={() => verify.mutate('REJECTED')}
            >
              Reject
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Upload a certificate (PDF or image, ≤ 2 MB) and keep its link in the draft. */
function CertificateField({
  label,
  restaurantId,
  url,
  onChange,
}: {
  label: string;
  restaurantId: string;
  url: string;
  onChange: (url: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > UPLOAD_MAX_BYTES) {
      toast.error('Files must be 2 MB or smaller');
      return;
    }
    setBusy(true);
    try {
      const res = await uploadDocument(restaurantId, file);
      onChange(res.url);
      toast.success(`${label} uploaded. Save to keep it.`);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <span className="text-sm font-medium text-ink">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-ink hover:border-brand-500"
          >
            <FileText className="size-4 text-muted" aria-hidden /> View certificate
          </a>
        ) : (
          <span className="text-sm text-muted">Not uploaded</span>
        )}
        <input
          ref={input}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={`Upload ${label}`}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={busy}
          onClick={() => input.current?.click()}
        >
          <Upload aria-hidden /> {url ? 'Replace' : 'Upload'}
        </Button>
        {url && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
            Remove
          </Button>
        )}
      </div>
      <span className="text-sm text-muted">PDF or photo, up to 2 MB</span>
    </div>
  );
}
