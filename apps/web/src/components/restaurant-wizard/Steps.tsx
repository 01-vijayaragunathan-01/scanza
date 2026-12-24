'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { AlertTriangle, ConciergeBell, MonitorSmartphone, QrCode } from 'lucide-react';
import {
  checkThemeContrast,
  fontLabel,
  SITE_FONTS,
  readableTextOn,
  THEME_PRESETS,
  type TenantTheme,
} from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { cn } from '@/lib/cn';
import { ImagePicker } from './ImagePicker';
import {
  applyPreset,
  matchingPreset,
  type ImageValue,
  type WizardMode,
  type WizardValues,
} from './model';
import { SlugField, type SlugStatus } from './SlugField';

// ---------- shared bits ----------

function StepHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-6">
      <h2 className="font-heading text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-muted">{description}</p>
    </div>
  );
}

/** Radio cards (native radios, so arrow keys and screen readers work). */
function ChoiceCards<T extends string>({
  name,
  legend,
  value,
  onChange,
  options,
  columns = 3,
}: {
  name: string;
  legend: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; description?: string; icon?: React.ReactNode }[];
  columns?: 2 | 3;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink">{legend}</legend>
      <div className={cn('grid gap-3', columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              'relative flex cursor-pointer flex-col gap-1 rounded-xl border bg-card p-4 transition-colors',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600',
              value === o.value
                ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600 dark:bg-brand-500/15'
                : 'border-line hover:border-brand-300 dark:hover:border-brand-500/40',
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.icon && (
              <span className="mb-1 text-brand-700 [&_svg]:size-6 dark:text-brand-300">
                {o.icon}
              </span>
            )}
            <span className="font-medium text-ink">{o.label}</span>
            {o.description && <span className="text-sm text-muted">{o.description}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// ---------- 1. Basics ----------

export function StepBasics({
  mode,
  originalSlug,
  onSlugEdited,
  onSlugStatus,
}: {
  mode: WizardMode;
  originalSlug?: string;
  onSlugEdited: () => void;
  onSlugStatus: (s: SlugStatus) => void;
}) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<WizardValues>();
  const slug = useWatch({ control, name: 'slug' });
  const slugReg = register('slug', { onChange: onSlugEdited });

  return (
    <>
      <StepHeading
        title="Basics"
        description={
          mode === 'create'
            ? 'Name and address of the restaurant.'
            : 'Name, web address and contact details.'
        }
      />
      <div className="flex flex-col gap-4">
        <Input
          label="Restaurant name"
          required
          autoComplete="off"
          error={errors.name?.message}
          {...register('name')}
        />
        <SlugField
          value={slug}
          original={originalSlug}
          error={errors.slug?.message}
          onStatus={onSlugStatus}
          inputProps={slugReg}
        />
        <Input
          label="Address"
          hint="Optional · shown on the site"
          autoComplete="off"
          error={errors.address?.message}
          {...register('address')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Phone"
            type="tel"
            hint="Optional"
            autoComplete="off"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Input
            label="Tax (GST %)"
            type="number"
            inputMode="numeric"
            min={0}
            max={28}
            step={1}
            required
            hint="Added to every bill. Usually 5% for restaurants."
            error={errors.taxPercent?.message}
            {...register('taxPercent', { valueAsNumber: true })}
          />
        </div>
      </div>
    </>
  );
}

// ---------- 2. Ordering ----------

const CHANNELS: {
  name: 'qrOrdering' | 'waiterOrdering' | 'kioskOrdering';
  label: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    name: 'qrOrdering',
    label: 'Guests order with the table QR',
    description:
      'Guests scan the QR on their table, order and track it on their phone. When off, the QR only shows the menu with a “Call waiter” button.',
    icon: <QrCode />,
  },
  {
    name: 'waiterOrdering',
    label: 'Waiters take orders',
    description: 'Waiters take orders at the table on their phones.',
    icon: <ConciergeBell />,
  },
  {
    name: 'kioskOrdering',
    label: 'Self-order kiosk',
    description:
      'Guests order on a touchscreen in the restaurant (tablet, counter or floor kiosk) and get an order number.',
    icon: <MonitorSmartphone />,
  },
];

export function StepOrdering() {
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<WizardValues>();
  const values = useWatch({ control, name: ['qrOrdering', 'waiterOrdering', 'kioskOrdering'] });
  const error = errors.qrOrdering?.message;
  return (
    <>
      <StepHeading
        title="How guests order"
        description="Turn on any combination. You can change this later."
      />
      <fieldset aria-describedby={error ? 'ordering-error' : undefined}>
        <legend className="sr-only">Ways to order</legend>
        <ul className="flex flex-col gap-3">
          {CHANNELS.map((c, i) => (
            <li
              key={c.name}
              className={cn(
                'flex items-start gap-4 rounded-xl border p-4 transition-colors',
                values[i]
                  ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/10'
                  : 'border-line bg-card',
              )}
            >
              <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 [&_svg]:size-5">
                {c.icon}
              </span>
              <div className="min-w-0 flex-1">
                <Switch
                  checked={values[i] ?? false}
                  onCheckedChange={(v) =>
                    setValue(c.name, v, { shouldDirty: true, shouldValidate: true })
                  }
                  label={c.label}
                  description={c.description}
                />
              </div>
            </li>
          ))}
        </ul>
        {error && (
          <p id="ordering-error" role="alert" className="mt-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </fieldset>
    </>
  );
}

// ---------- 3. Branding ----------

export function StepBranding({
  logo,
  hero,
  onLogo,
  onHero,
}: {
  logo: ImageValue;
  hero: ImageValue;
  onLogo: (v: ImageValue) => void;
  onHero: (v: ImageValue) => void;
}) {
  const {
    register,
    formState: { errors },
  } = useFormContext<WizardValues>();
  return (
    <>
      <StepHeading
        title="Branding"
        description="Logo and the first thing guests see on the site."
      />
      <div className="flex flex-col gap-5">
        <ImagePicker
          label="Logo"
          hint="Square, at least 200 × 200 px. JPG, PNG or WebP, up to 2 MB."
          value={logo}
          onChange={onLogo}
          aspect="square"
        />
        <ImagePicker
          label="Hero image"
          hint="Wide photo of the food or the place, e.g. 1600 × 900 px. Up to 2 MB."
          value={hero}
          onChange={onHero}
          aspect="wide"
        />
        <Input
          label="Hero title"
          required
          hint="Up to 80 characters, e.g. “Fresh dosas since 1998”."
          maxLength={80}
          error={errors.theme?.hero?.title?.message}
          {...register('theme.hero.title')}
        />
        <Input
          label="Hero subtitle"
          hint="Optional, up to 160 characters."
          maxLength={160}
          error={errors.theme?.hero?.subtitle?.message}
          {...register('theme.hero.subtitle')}
        />
      </div>
    </>
  );
}

// ---------- 4. Theme ----------

const COLOR_FIELDS: { key: keyof TenantTheme['colors']; label: string; hint: string }[] = [
  { key: 'primary', label: 'Primary', hint: 'Buttons and highlights' },
  { key: 'secondary', label: 'Secondary', hint: 'Hero gradient and accents' },
  { key: 'accent', label: 'Accent', hint: 'Small highlights' },
  { key: 'background', label: 'Background', hint: 'Page background' },
  { key: 'surface', label: 'Surface', hint: 'Cards and panels' },
  { key: 'text', label: 'Text', hint: 'Main text' },
  { key: 'mutedText', label: 'Muted text', hint: 'Descriptions and secondary text' },
];

export function StepTheme() {
  const { control, setValue, register } = useFormContext<WizardValues>();
  const theme = useWatch({ control, name: 'theme' }) as TenantTheme;
  const preset = matchingPreset(theme);
  const warnings = checkThemeContrast(theme);
  const set = (path: Parameters<typeof setValue>[0], value: unknown) =>
    setValue(path, value as never, { shouldDirty: true, shouldValidate: true });

  const contrastFor = (key: keyof TenantTheme['colors']) => {
    const c = theme.colors;
    if (key === 'primary') return readableTextOn(c.primary);
    if (key === 'text' || key === 'mutedText') return c.background;
    if (key === 'background' || key === 'surface') return c.text;
    return undefined;
  };

  return (
    <>
      <StepHeading
        title="Theme"
        description="Start from a preset, then fine-tune. The preview updates as you go."
      />
      <div className="flex flex-col gap-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">
            Preset {preset ? '' : <span className="font-normal text-muted">· customised</span>}
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.values(THEME_PRESETS).map((p) => (
              <Button
                key={p.id}
                variant="outline"
                aria-pressed={preset === p.id}
                onClick={() => set('theme', applyPreset(theme, p.theme))}
                className={cn(
                  'h-auto flex-col items-stretch gap-2 rounded-xl p-3 text-left whitespace-normal',
                  preset === p.id && 'border-brand-600 ring-1 ring-brand-600',
                )}
              >
                <span className="flex overflow-hidden rounded-md border border-line" aria-hidden>
                  {(['background', 'primary', 'secondary', 'accent', 'text'] as const).map((k) => (
                    <span
                      key={k}
                      className="h-6 flex-1"
                      style={{ background: p.theme.colors[k] }}
                    />
                  ))}
                </span>
                <span className="font-medium text-ink">{p.name}</span>
              </Button>
            ))}
          </div>
        </fieldset>

        {warnings.length > 0 && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
          >
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4 shrink-0" aria-hidden /> Some text may be hard to
              read
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-6">
              {warnings.map((w) => (
                <li key={w.pair}>{w.message}</li>
              ))}
            </ul>
            <p className="mt-1.5 text-amber-900 dark:text-amber-200">
              You can still save; guests with low vision may struggle.
            </p>
          </div>
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Colours</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {COLOR_FIELDS.map((f) => (
              <ColorPicker
                key={f.key}
                label={f.label}
                hint={f.hint}
                value={theme.colors[f.key]}
                contrastWith={contrastFor(f.key)}
                onChange={(hex) => set(`theme.colors.${f.key}`, hex)}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-ink">Buttons</legend>
          <Select
            label="Corners"
            options={[
              { value: 'none', label: 'Square' },
              { value: 'sm', label: 'Slightly rounded' },
              { value: 'md', label: 'Rounded' },
              { value: 'lg', label: 'Very rounded' },
              { value: 'full', label: 'Pill' },
            ]}
            {...register('theme.button.radius')}
          />
          <Select
            label="Style"
            options={[
              { value: 'solid', label: 'Solid' },
              { value: 'outline', label: 'Outline' },
              { value: 'soft', label: 'Soft' },
            ]}
            {...register('theme.button.style')}
          />
          <Switch
            label="Shine on hover"
            checked={theme.button.shine}
            onCheckedChange={(v) => set('theme.button.shine', v)}
          />
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-ink">Fonts</legend>
          <Select
            label="Headings"
            options={SITE_FONTS.map((f) => ({ value: f, label: fontLabel(f) }))}
            {...register('theme.font.heading')}
          />
          <Select
            label="Body text"
            options={SITE_FONTS.map((f) => ({ value: f, label: fontLabel(f) }))}
            {...register('theme.font.body')}
          />
          <Select
            label="Text size"
            value={theme.font.scale ?? 'md'}
            options={[
              { value: 'sm', label: 'Smaller' },
              { value: 'md', label: 'Normal' },
              { value: 'lg', label: 'Larger (easier to read)' },
            ]}
            onChange={(e) => set('theme.font.scale', e.target.value as 'sm' | 'md' | 'lg')}
          />
          <p className="self-end pb-2 text-sm text-muted">
            31 fonts: any of them works for headings or for text.
          </p>
        </fieldset>

        <ChoiceCards
          name="homeStyle"
          legend="Home page"
          value={theme.layout.homeStyle ?? 'hub'}
          onChange={(v) => set('theme.layout.homeStyle', v)}
          options={[
            {
              value: 'hub',
              label: 'Mobile hub',
              description: 'Logo, open now, rating, big Menu and Feedback buttons',
            },
            { value: 'classic', label: 'Classic', description: 'A big hero picture and sections' },
          ]}
        />
        <ChoiceCards
          name="cardStyle"
          legend="Cards"
          value={theme.layout.cardStyle ?? 'outline'}
          onChange={(v) => set('theme.layout.cardStyle', v)}
          options={[
            { value: 'outline', label: 'Thin outline', description: 'Clean and light' },
            { value: 'shadow', label: 'Soft shadow', description: 'Cards float a little' },
            { value: 'flat', label: 'Flat', description: 'No border' },
          ]}
        />

        <ChoiceCards
          name="menuStyle"
          legend="Menu layout"
          value={theme.layout.menuStyle}
          onChange={(v) => set('theme.layout.menuStyle', v)}
          options={[
            { value: 'cards', label: 'Cards', description: 'Photo beside the details' },
            { value: 'grid', label: 'Grid', description: 'Photo tiles, 2+ per row' },
            { value: 'list', label: 'List', description: 'Compact rows' },
          ]}
        />
        <ChoiceCards
          name="heroStyle"
          legend="Hero style"
          value={theme.layout.heroStyle}
          onChange={(v) => set('theme.layout.heroStyle', v)}
          options={[
            { value: 'image', label: 'Full image', description: 'Text over the photo' },
            { value: 'split', label: 'Split', description: 'Text beside the photo' },
            { value: 'minimal', label: 'Minimal', description: 'Text only' },
          ]}
        />
        <Switch
          label="Show a “Veg only” filter on the menu"
          checked={theme.layout.showVegFilter}
          onCheckedChange={(v) => set('theme.layout.showVegFilter', v)}
        />
      </div>
    </>
  );
}

// ---------- 5. Owner ----------

export function StepOwner() {
  const {
    register,
    formState: { errors },
  } = useFormContext<WizardValues>();
  return (
    <>
      <StepHeading
        title="People"
        description="Who runs this restaurant. Each person signs in on the restaurant’s own website (/staff) with a temporary password, and sees what their role allows. Waiters and chefs are added later under Staff."
      />
      <div className="flex flex-col gap-4">
        <Input
          label="Owner name"
          required
          autoComplete="off"
          error={errors.owner?.name?.message}
          {...register('owner.name')}
        />
        <Input
          label="Owner email"
          type="email"
          required
          autoComplete="off"
          hint="If this email already has a Scanzaa account, they keep their password and get access to this restaurant."
          error={errors.owner?.email?.message}
          {...register('owner.email')}
        />
        <Input
          label="Owner phone"
          type="tel"
          hint="Optional"
          autoComplete="off"
          error={errors.owner?.phone?.message}
          {...register('owner.phone')}
        />
        {(['manager', 'cashier'] as const).map((who) => (
          <fieldset
            key={who}
            className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2"
          >
            <legend className="px-1 text-sm font-medium text-ink">
              {who === 'manager' ? 'Manager' : 'Cashier'}{' '}
              <span className="font-normal text-muted">(optional)</span>
            </legend>
            <p className="text-sm text-muted sm:col-span-2">
              {who === 'manager'
                ? 'Runs the day: menu, offers, tables, orders, billing, waiters and chefs.'
                : 'Makes and settles bills, sees live orders.'}
            </p>
            <Input
              label={`${who === 'manager' ? 'Manager' : 'Cashier'} name`}
              autoComplete="off"
              error={errors[who]?.name?.message}
              {...register(`${who}.name`)}
            />
            <Input
              label={`${who === 'manager' ? 'Manager' : 'Cashier'} email`}
              type="email"
              autoComplete="off"
              error={errors[who]?.email?.message}
              {...register(`${who}.email`)}
            />
          </fieldset>
        ))}
      </div>
    </>
  );
}
