'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FormProvider, useForm, useWatch, type FieldErrors, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check, Monitor, Smartphone } from 'lucide-react';
import {
  Permission,
  slugify,
  type CreateRestaurantInput,
  type CreateRestaurantResult,
  type LeadConversionPrefill,
  type RestaurantDetailDto,
  type TenantTheme,
  type ThemeUpdateResult,
  type UpdateRestaurantInput,
} from '@scanzaa/shared';
import { takeLeadPrefill } from '@/components/platform/leadPrefill';
import { TenantPreview, type PreviewDevice } from '@/components/tenant/TenantPreview';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ApiError, apiGet, apiPatch, apiPost } from '@/lib/api';
import { usePermission } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { uploadImage } from '@/lib/uploads';
import {
  createDefaults,
  createWizardSchema,
  editDefaults,
  editWizardSchema,
  imageFromUrl,
  imageSrc,
  stableJson,
  stepsFor,
  type ImageValue,
  type WizardMode,
  type WizardValues,
} from './model';
import type { SlugStatus } from './SlugField';
import { StepBasics, StepBranding, StepOrdering, StepOwner, StepTheme } from './Steps';
import { WizardResult } from './WizardResult';

type Saving = null | 'DRAFT' | 'ACTIVE' | 'save' | 'publish';

/** Theme with the images that are already uploaded (picked files are added after upload). */
function themeWithImages(
  theme: TenantTheme,
  logoUrl: string | undefined,
  heroUrl: string | undefined,
): TenantTheme {
  return {
    colors: theme.colors,
    button: theme.button,
    font: theme.font,
    layout: theme.layout,
    hero: {
      title: theme.hero.title,
      subtitle: theme.hero.subtitle,
      ...(heroUrl ? { imageUrl: heroUrl } : {}),
    },
    ...(logoUrl ? { logoUrl } : {}),
  };
}
const uploadedUrl = (img: ImageValue) => (img.kind === 'url' ? img.url : undefined);

/**
 * Add Website wizard (SCANZAA.md Prompt 16), also used to edit a restaurant. Five steps when creating (Basics,
 * Ordering, Branding, Theme, Owner), four when editing. Logo and hero image upload after the restaurant exists.
 */
export function RestaurantWizard({
  mode,
  restaurant: initialRestaurant,
  leadId,
}: {
  mode: WizardMode;
  restaurant?: RestaurantDetailDto;
  leadId?: string;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const steps = stepsFor(mode);
  // Publishing a draft is PATCH /status (restaurant.suspend): the Scanzaa team only, not owners.
  const canPublish = usePermission(Permission.RESTAURANT_SUSPEND);
  const [baseline, setBaseline] = useState(initialRestaurant);

  const form = useForm<WizardValues>({
    resolver: zodResolver(
      mode === 'create' ? createWizardSchema : editWizardSchema,
    ) as Resolver<WizardValues>,
    defaultValues: baseline ? editDefaults(baseline) : createDefaults(),
    mode: 'onTouched',
  });
  const { control, setValue, getValues, trigger, setError, reset, handleSubmit, formState } = form;

  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(mode === 'edit' ? steps.length - 1 : 0);
  const [logo, setLogo] = useState<ImageValue>(
    imageFromUrl(baseline?.theme.logoUrl ?? baseline?.logoUrl),
  );
  const [hero, setHero] = useState<ImageValue>(imageFromUrl(baseline?.theme.hero.imageUrl));
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [saving, setSaving] = useState<Saving>(null);
  const [result, setResult] = useState<{
    data: CreateRestaurantResult;
    uploadFailed: string[];
  } | null>(null);
  const [lead, setLead] = useState<{ state: 'loading' | 'ready' | 'error'; name?: string } | null>(
    leadId ? { state: 'loading' } : null,
  );
  const slugStatus = useRef<SlugStatus>({ state: 'idle' });
  const slugEdited = useRef(mode === 'edit');
  const panel = useRef<HTMLDivElement>(null);
  const imagesChanged =
    logo.kind === 'file' ||
    hero.kind === 'file' ||
    uploadedUrl(logo) !== (baseline?.theme.logoUrl ?? baseline?.logoUrl ?? undefined) ||
    uploadedUrl(hero) !== baseline?.theme.hero.imageUrl;
  const dirty = (formState.isDirty || imagesChanged) && !result;

  // Web address follows the name until someone edits it by hand (create only).
  const name = useWatch({ control, name: 'name' });
  useEffect(() => {
    if (slugEdited.current) return;
    setValue('slug', name.trim() ? slugify(name) : '', {
      shouldValidate: formState.touchedFields.slug === true,
    });
  }, [name, setValue, formState.touchedFields.slug]);

  // From "Convert to website": prefill from the leads board (or ask the API after a reload). Once only, even
  // when React runs effects twice in development.
  const leadStarted = useRef(false);
  useEffect(() => {
    if (!leadId || leadStarted.current) return;
    leadStarted.current = true;
    (async () => {
      try {
        const p =
          takeLeadPrefill(leadId) ??
          (await apiPost<LeadConversionPrefill>(`/leads/${encodeURIComponent(leadId)}/convert`));
        const d = createDefaults();
        reset({
          ...d,
          name: p.name,
          slug: p.suggestedSlug,
          phone: p.phone ?? '',
          address: p.address ?? '',
          theme: { ...d.theme, hero: { ...d.theme.hero, title: p.name } },
          owner: { name: p.owner.name, email: p.owner.email ?? '', phone: p.owner.phone ?? '' },
          ...(p.ordering
            ? {
                qrOrdering: p.ordering.qr,
                waiterOrdering: p.ordering.waiter,
                kioskOrdering: p.ordering.kiosk,
              }
            : {}),
        });
        slugEdited.current = false;
        setLead({ state: 'ready', name: p.name });
      } catch (err) {
        setLead({ state: 'error' });
        toast.error(err);
      }
    })();
  }, [leadId, reset]);

  // Warn before leaving with unsaved work.
  useEffect(() => {
    if (!dirty || saving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, saving]);

  // Free picked-image previews.
  const latest = useRef({ logo, hero });
  latest.current = { logo, hero };
  useEffect(
    () => () => {
      for (const img of [latest.current.logo, latest.current.hero]) {
        if (img.kind === 'file') URL.revokeObjectURL(img.previewUrl);
      }
    },
    [],
  );

  const goTo = (i: number) => {
    setStep(i);
    setReached((r) => Math.max(r, i));
    if (steps[i]?.id === 'branding' && !getValues('theme.hero.title').trim()) {
      setValue('theme.hero.title', getValues('name').trim().slice(0, 80));
    }
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  };

  const validateStep = async (i: number): Promise<boolean> => {
    const s = steps[i];
    if (!s) return true;
    const ok = await trigger(s.fields as Parameters<typeof trigger>[0], { shouldFocus: true });
    if (!ok) return false;
    if (s.id === 'basics') {
      const st = slugStatus.current;
      if (st.state === 'checking') {
        toast.info('Still checking the web address — try again in a moment.');
        return false;
      }
      if (st.state === 'unavailable') {
        setError('slug', { message: st.message }, { shouldFocus: true });
        return false;
      }
    }
    return true;
  };

  const next = async () => {
    if (await validateStep(step)) goTo(step + 1);
  };
  const jump = async (i: number) => {
    if (i === step) return;
    if (i < step || (await validateStep(step))) goTo(i);
  };

  /** First step that has an error (after a full-form validation). */
  const onInvalid = (errors: FieldErrors<WizardValues>) => {
    const has = (path: string) =>
      path
        .split('.')
        .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], errors) !==
      undefined;
    const i = steps.findIndex((s) => s.fields.some(has));
    if (i >= 0) goTo(i);
    toast.error('Some details need fixing first.');
  };

  const showApiError = (err: unknown) => {
    if (err instanceof ApiError) {
      const field = (err.details as { field?: string } | undefined)?.field;
      if (field === 'slug') {
        setError('slug', { message: err.message });
        goTo(0);
      } else if (mode === 'create' && /owner/i.test(err.message)) {
        setError('owner.email', { message: err.message });
        goTo(steps.length - 1);
      }
    }
    toast.error(err);
  };

  /** Upload picked files; returns final URLs (undefined = no image) and which uploads failed. */
  const uploadPending = async (rid: string) => {
    const failed: string[] = [];
    const one = async (img: ImageValue, what: string) => {
      if (img.kind !== 'file') return uploadedUrl(img);
      try {
        return await uploadImage(rid, img.file);
      } catch {
        failed.push(what);
        return undefined;
      }
    };
    const logoUrl = await one(logo, 'logo');
    const heroUrl = await one(hero, 'hero image');
    return { logoUrl, heroUrl, failed };
  };

  // ---------- create ----------

  const create = (status: 'DRAFT' | 'ACTIVE') =>
    handleSubmit(async (v) => {
      if (slugStatus.current.state === 'unavailable') {
        setError('slug', { message: slugStatus.current.message });
        return goTo(0);
      }
      setSaving(status);
      const body: CreateRestaurantInput = {
        name: v.name,
        slug: v.slug,
        qrOrdering: v.qrOrdering,
        waiterOrdering: v.waiterOrdering,
        kioskOrdering: v.kioskOrdering,
        taxPercent: v.taxPercent,
        status,
        theme: themeWithImages(v.theme, uploadedUrl(logo), uploadedUrl(hero)),
        owner: {
          name: v.owner.name,
          email: v.owner.email,
          ...(v.owner.phone ? { phone: v.owner.phone } : {}),
        },
        staff: [
          ...(v.manager?.email ? [{ ...v.manager, role: 'MANAGER' as const }] : []),
          ...(v.cashier?.email ? [{ ...v.cashier, role: 'CASHIER' as const }] : []),
        ],
        ...(v.address.trim() ? { address: v.address.trim() } : {}),
        ...(v.phone ? { phone: v.phone } : {}),
        ...(uploadedUrl(logo) ? { logoUrl: uploadedUrl(logo) } : {}),
        ...(leadId && lead?.state === 'ready' ? { leadId } : {}),
      };
      let created: CreateRestaurantResult;
      try {
        created = await apiPost<CreateRestaurantResult>('/restaurants', body);
      } catch (err) {
        setSaving(null);
        return showApiError(err);
      }
      // The restaurant exists now: upload images and attach them. Problems here don't undo the creation.
      const rid = created.restaurant.id;
      const { logoUrl, heroUrl, failed } = await uploadPending(rid);
      let restaurant = created.restaurant;
      if (logo.kind === 'file' || hero.kind === 'file') {
        try {
          if (logoUrl || heroUrl) {
            restaurant = (
              await apiPatch<ThemeUpdateResult>(
                `/restaurants/${rid}/theme`,
                themeWithImages(v.theme, logoUrl, heroUrl),
              )
            ).restaurant;
          }
          if (logoUrl)
            restaurant = await apiPatch<RestaurantDetailDto>(`/restaurants/${rid}`, { logoUrl });
        } catch {
          if (logoUrl) failed.push('logo');
          if (heroUrl) failed.push('hero image');
        }
      }
      const uploadFailed = [...new Set(failed)];
      toast.success(status === 'ACTIVE' ? `${v.name} is live` : `${v.name} saved as a draft`);
      if (uploadFailed.length)
        toast.error(`The ${uploadFailed.join(' and ')} couldn’t be uploaded.`);
      setResult({ data: { ...created, restaurant }, uploadFailed });
      setSaving(null);
      requestAnimationFrame(() => document.getElementById('result-title')?.focus());
    }, onInvalid)();

  // ---------- edit ----------

  const save = (publish: boolean) =>
    handleSubmit(async (v) => {
      if (!baseline) return;
      if (slugStatus.current.state === 'unavailable') {
        setError('slug', { message: slugStatus.current.message });
        return goTo(0);
      }
      if (v.slug !== baseline.slug) {
        const ok = await confirm({
          title: 'Change the web address?',
          description: `QR codes already printed for ${baseline.slug} stop working. You’ll need to print the QR sheet again.`,
          confirmLabel: 'Change address',
          danger: true,
        });
        if (!ok) return;
      }
      setSaving(publish ? 'publish' : 'save');
      const rid = baseline.id;
      try {
        const { logoUrl, heroUrl, failed } = await uploadPending(rid);
        const patch: UpdateRestaurantInput = {};
        if (v.name !== baseline.name) patch.name = v.name;
        if (v.slug !== baseline.slug) patch.slug = v.slug;
        for (const k of ['qrOrdering', 'waiterOrdering', 'kioskOrdering'] as const) {
          if (v[k] !== baseline[k]) patch[k] = v[k];
        }
        if ((v.address.trim() || null) !== baseline.address)
          patch.address = v.address.trim() || null;
        if ((v.phone || null) !== baseline.phone) patch.phone = v.phone || null;
        if (v.taxPercent !== baseline.taxPercent) patch.taxPercent = v.taxPercent;
        if ((logoUrl ?? null) !== baseline.logoUrl && !failed.includes('logo'))
          patch.logoUrl = logoUrl ?? null;
        if (Object.keys(patch).length > 0)
          await apiPatch<RestaurantDetailDto>(`/restaurants/${rid}`, patch);

        const theme = themeWithImages(
          v.theme,
          failed.includes('logo') ? uploadedUrl(logo) : logoUrl,
          failed.includes('hero image') ? uploadedUrl(hero) : heroUrl,
        );
        let warnings = 0;
        if (stableJson(theme) !== stableJson(baseline.theme)) {
          warnings = (await apiPatch<ThemeUpdateResult>(`/restaurants/${rid}/theme`, theme))
            .warnings.length;
        }
        if (publish && baseline.status === 'DRAFT')
          await apiPatch(`/restaurants/${rid}/status`, { status: 'ACTIVE' });

        const fresh = await apiGet<RestaurantDetailDto>(`/restaurants/${rid}`);
        setBaseline(fresh);
        reset(editDefaults(fresh));
        setLogo(imageFromUrl(fresh.theme.logoUrl ?? fresh.logoUrl));
        setHero(imageFromUrl(fresh.theme.hero.imageUrl));
        toast.success(
          publish && baseline.status === 'DRAFT' ? `${fresh.name} is live` : 'Changes saved',
        );
        if (failed.length)
          toast.error(`The ${failed.join(' and ')} couldn’t be uploaded. Try again.`);
        if (warnings)
          toast.info('Saved, but some text colours are hard to read. See the Theme step.');
        router.refresh();
      } catch (err) {
        showApiError(err);
      } finally {
        setSaving(null);
      }
    }, onInvalid)();

  // ---------- render ----------

  const values = useWatchAll(control);

  if (result) {
    return (
      <WizardResult
        result={result.data}
        uploadFailed={result.uploadFailed}
        onAddAnother={() => {
          setResult(null);
          reset(createDefaults());
          setLogo({ kind: 'none' });
          setHero({ kind: 'none' });
          slugEdited.current = false;
          setStep(0);
          setReached(0);
          setLead(null);
          router.replace('/dashboard/restaurants/new');
        }}
      />
    );
  }

  const current = steps[step]!;
  const last = step === steps.length - 1;
  const showPreview = current.id === 'branding' || current.id === 'theme';
  const busy = saving !== null;
  const previewTheme = themeWithImages(values.theme, imageSrc(logo), imageSrc(hero));

  return (
    <FormProvider {...form}>
      {lead && (
        <p
          role="status"
          className={cn(
            'mb-4 rounded-xl border px-4 py-2.5 text-sm',
            lead.state === 'error'
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
              : 'border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200',
          )}
        >
          {lead.state === 'loading'
            ? 'Loading the lead’s details…'
            : lead.state === 'ready'
              ? `Filled in from the lead “${lead.name}”. Check everything before saving.`
              : 'Couldn’t load the lead. You can still fill in the details yourself.'}
        </p>
      )}

      {/* Progress */}
      <nav aria-label="Wizard steps" className="mb-6">
        <div
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of ${steps.length}: ${current.label}`}
          className="mb-3 h-1.5 overflow-hidden rounded-full bg-brand-50 dark:bg-brand-500/15"
        >
          <div
            className="h-full rounded-full bg-brand-600 transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${((step + 1) / steps.length) * 100}%` }}
          />
        </div>
        <ol className="flex flex-wrap gap-x-1 gap-y-2">
          {steps.map((s, i) => {
            const done = i < step || (mode === 'edit' && i !== step);
            const reachable = i <= reached;
            return (
              <li key={s.id}>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!reachable || busy}
                  aria-current={i === step ? 'step' : undefined}
                  onClick={() => void jump(i)}
                  className={cn(
                    'gap-2',
                    i === step &&
                      'bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'grid size-5 place-items-center rounded-full text-xs font-semibold',
                      i === step
                        ? 'bg-brand-700 text-white'
                        : done && reachable
                          ? 'bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-300'
                          : 'bg-surface text-muted',
                    )}
                  >
                    {done && reachable && i !== step ? <Check className="size-3" /> : i + 1}
                  </span>
                  {s.label}
                </Button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div
        className={cn(
          'grid gap-6',
          showPreview &&
            'xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]',
        )}
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!last) void next();
          }}
          className={cn('min-w-0', !showPreview && 'max-w-2xl')}
        >
          <div
            ref={panel}
            tabIndex={-1}
            aria-label={`Step ${step + 1} of ${steps.length}: ${current.label}`}
            className="scroll-mt-24 rounded-2xl border border-line bg-card p-5 shadow-card outline-none sm:p-6"
          >
            {current.id === 'basics' && (
              <StepBasics
                mode={mode}
                originalSlug={baseline?.slug}
                onSlugEdited={() => {
                  slugEdited.current = true;
                }}
                onSlugStatus={(s) => {
                  slugStatus.current = s;
                }}
              />
            )}
            {current.id === 'ordering' && <StepOrdering />}
            {current.id === 'branding' && (
              <StepBranding logo={logo} hero={hero} onLogo={setLogo} onHero={setHero} />
            )}
            {current.id === 'theme' && <StepTheme />}
            {current.id === 'owner' && <StepOwner />}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="ghost"
              leftIcon={<ArrowLeft />}
              disabled={step === 0 || busy}
              onClick={() => goTo(step - 1)}
            >
              Back
            </Button>
            <div className="flex flex-wrap gap-2">
              {mode === 'edit' && (
                <>
                  {baseline?.status === 'DRAFT' && last && canPublish && (
                    <Button
                      variant="outline"
                      loading={saving === 'publish'}
                      disabled={busy}
                      onClick={() => void save(true)}
                    >
                      Save &amp; publish
                    </Button>
                  )}
                  <Button
                    variant={last ? 'primary' : 'outline'}
                    loading={saving === 'save'}
                    disabled={busy}
                    onClick={() => void save(false)}
                  >
                    Save changes
                  </Button>
                </>
              )}
              {mode === 'create' && last && (
                <>
                  <Button
                    variant="outline"
                    loading={saving === 'DRAFT'}
                    disabled={busy}
                    onClick={() => void create('DRAFT')}
                  >
                    Save as draft
                  </Button>
                  <Button
                    loading={saving === 'ACTIVE'}
                    disabled={busy}
                    onClick={() => void create('ACTIVE')}
                  >
                    Publish
                  </Button>
                </>
              )}
              {!last && (
                <Button
                  type="submit"
                  rightIcon={<ArrowRight />}
                  disabled={busy}
                  variant={mode === 'edit' ? 'ghost' : 'primary'}
                >
                  Next
                </Button>
              )}
            </div>
          </div>
        </form>

        {showPreview && (
          <aside aria-label="Live preview" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">
                <span className="font-medium text-ink">Live preview</span> · sample menu
              </p>
              <div
                role="group"
                aria-label="Preview size"
                className="inline-flex rounded-lg border border-line bg-card p-0.5"
              >
                {(
                  [
                    { v: 'desktop', label: 'Desktop', icon: <Monitor /> },
                    { v: 'mobile', label: 'Phone', icon: <Smartphone /> },
                  ] as const
                ).map((o) => (
                  <Button
                    key={o.v}
                    variant="ghost"
                    size="sm"
                    aria-pressed={device === o.v}
                    leftIcon={o.icon}
                    onClick={() => setDevice(o.v)}
                    className={cn(
                      device === o.v &&
                        'bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300',
                    )}
                  >
                    {o.label}
                  </Button>
                ))}
              </div>
            </div>
            <TenantPreview
              theme={previewTheme}
              name={values.name}
              qrOrdering={values.qrOrdering}
              device={device}
            />
          </aside>
        )}
      </div>
    </FormProvider>
  );
}

/** Whole form, re-rendering on every change (for the live preview). */
function useWatchAll(control: ReturnType<typeof useForm<WizardValues>>['control']): WizardValues {
  return useWatch({ control }) as WizardValues;
}
