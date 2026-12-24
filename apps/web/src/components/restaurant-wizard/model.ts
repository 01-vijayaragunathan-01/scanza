import { z } from 'zod';
import {
  createRestaurantSchema,
  DEFAULT_THEME_PRESET,
  emailSchema,
  nameSchema,
  hasAnyOrderingChannel,
  phoneSchema,
  slugSchema,
  tenantThemeSchema,
  THEME_PRESETS,
  type RestaurantDetailDto,
  type TenantTheme,
} from '@scanzaa/shared';

const shape = createRestaurantSchema.shape;

/**
 * Wizard form = the shared create schema (Rule 8) with form-friendly optional fields ('' = empty). Images are
 * kept outside the form (see ImageValue) because they can only be uploaded once the restaurant exists.
 */
const ownerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.or(z.literal('')),
});

/** Manager / Cashier given with the website (2026-12-24): leave both empty, or fill in name and email. */
const optionalPerson = z
  .object({ name: z.string().trim().max(80), email: z.string().trim().toLowerCase() })
  .superRefine((v, ctx) => {
    if (!v.name && !v.email) return;
    if (!nameSchema.safeParse(v.name).success) {
      ctx.addIssue({ code: 'custom', path: ['name'], message: 'Enter their name' });
    }
    if (!emailSchema.safeParse(v.email).success) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email' });
    }
  });

const baseSchema = z.object({
  name: shape.name,
  slug: slugSchema,
  address: z
    .string()
    .trim()
    .max(300, 'At most 300 characters')
    .refine((v) => v === '' || v.length >= 3, 'At least 3 characters'),
  phone: phoneSchema.or(z.literal('')),
  taxPercent: z
    .number({ error: 'Enter a number from 0 to 28' })
    .int('Whole numbers only')
    .min(0, 'Enter a number from 0 to 28')
    .max(28, 'GST slabs go up to 28%'),
  qrOrdering: z.boolean(),
  waiterOrdering: z.boolean(),
  kioskOrdering: z.boolean(),
  theme: tenantThemeSchema,
});

/** At least one way to order (Prompt 21); shown on the Ordering step. */
const oneChannel = <
  T extends { qrOrdering: boolean; waiterOrdering: boolean; kioskOrdering: boolean },
>(
  v: T,
) => hasAnyOrderingChannel(v);
const NO_CHANNEL = { message: 'Turn on at least one way to order', path: ['qrOrdering'] };

export const createWizardSchema = baseSchema
  .extend({ owner: ownerSchema, manager: optionalPerson, cashier: optionalPerson })
  .refine(oneChannel, NO_CHANNEL);
export const editWizardSchema = baseSchema
  .extend({
    owner: ownerSchema.optional(),
    manager: optionalPerson.optional(),
    cashier: optionalPerson.optional(),
  })
  .refine(oneChannel, NO_CHANNEL);
export type WizardValues = z.infer<typeof createWizardSchema>;

export type WizardMode = 'create' | 'edit';

export type StepId = 'basics' | 'ordering' | 'branding' | 'theme' | 'owner';
export const STEPS: { id: StepId; label: string; fields: string[] }[] = [
  { id: 'basics', label: 'Basics', fields: ['name', 'slug', 'address', 'phone', 'taxPercent'] },
  { id: 'ordering', label: 'Ordering', fields: ['qrOrdering', 'waiterOrdering', 'kioskOrdering'] },
  { id: 'branding', label: 'Branding', fields: ['theme.hero.title', 'theme.hero.subtitle'] },
  { id: 'theme', label: 'Theme', fields: ['theme'] },
  {
    id: 'owner',
    label: 'People',
    fields: ['owner.name', 'owner.email', 'owner.phone', 'manager', 'cashier'],
  },
];
export const stepsFor = (mode: WizardMode) => (mode === 'create' ? STEPS : STEPS.slice(0, 4));

/** An image slot: nothing, an already-uploaded URL, or a picked file waiting for upload (with a preview URL). */
export type ImageValue =
  | { kind: 'none' }
  | { kind: 'url'; url: string }
  | { kind: 'file'; file: File; previewUrl: string };

export const imageFromUrl = (url: string | null | undefined): ImageValue =>
  url ? { kind: 'url', url } : { kind: 'none' };
export const imageSrc = (img: ImageValue): string | undefined =>
  img.kind === 'url' ? img.url : img.kind === 'file' ? img.previewUrl : undefined;

/** The theme part of a preset, keeping the hero text and images the user already chose. */
export function applyPreset(current: TenantTheme, presetTheme: TenantTheme): TenantTheme {
  return {
    ...presetTheme,
    hero: current.hero,
    ...(current.logoUrl ? { logoUrl: current.logoUrl } : {}),
    ...(current.site ? { site: current.site } : {}),
  };
}

/** JSON with sorted keys: the database (jsonb) doesn't keep key order, so compare themes this way. */
export const stableJson = (v: unknown): string =>
  JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b)))
      : val,
  );

/** Which preset the theme matches exactly (colours, button, fonts, layout), if any. */
export function matchingPreset(theme: TenantTheme): string | null {
  const strip = (t: TenantTheme) => stableJson([t.colors, t.button, t.font, t.layout]);
  const key = strip(theme);
  return Object.values(THEME_PRESETS).find((p) => strip(p.theme) === key)?.id ?? null;
}

export function createDefaults(): WizardValues {
  const preset = THEME_PRESETS[DEFAULT_THEME_PRESET].theme;
  return {
    name: '',
    slug: '',
    address: '',
    phone: '',
    taxPercent: 5,
    qrOrdering: true,
    waiterOrdering: true,
    kioskOrdering: false,
    theme: { ...preset, hero: { title: '', subtitle: preset.hero.subtitle } },
    owner: { name: '', email: '', phone: '' },
    manager: { name: '', email: '' },
    cashier: { name: '', email: '' },
  };
}

export function editDefaults(r: RestaurantDetailDto): WizardValues {
  const { colors, button, font, layout, hero } = r.theme;
  return {
    name: r.name,
    slug: r.slug,
    address: r.address ?? '',
    phone: r.phone ?? '',
    taxPercent: r.taxPercent,
    qrOrdering: r.qrOrdering,
    waiterOrdering: r.waiterOrdering,
    kioskOrdering: r.kioskOrdering,
    // Images live in their own state (ImageValue) while editing.
    theme: { colors, button, font, layout, hero: { title: hero.title, subtitle: hero.subtitle } },
    owner: undefined as unknown as WizardValues['owner'],
    // Editing a website doesn't touch its people (that is the Staff page).
    manager: { name: '', email: '' },
    cashier: { name: '', email: '' },
  };
}
