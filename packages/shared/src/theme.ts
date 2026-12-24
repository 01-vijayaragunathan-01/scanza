import { z } from 'zod';
import { siteSchema } from './site';

/** Tenant theme (SCANZAA.md Part 8) — stored in Restaurant.theme, injected as CSS variables. */

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a 6-digit hex color like #06B6D4');
const httpUrl = z.url({ protocol: /^https?$/, error: 'Use an http(s) URL' }).max(500);

/**
 * Every font a website can use, for headings and for body text alike (2026-12-24: 31 fonts). All variable Google
 * fonts except the first few kept from earlier (fixed weights there are declared in apps/web fonts.ts).
 */
export const SITE_FONTS = [
  // Modern sans
  'Inter',
  'Poppins',
  'Rubik',
  'Plus Jakarta Sans',
  'DM Sans',
  'Manrope',
  'Outfit',
  'Figtree',
  'Sora',
  'Urbanist',
  'Lexend',
  'Work Sans',
  'Montserrat',
  'Raleway',
  'Nunito',
  'Mulish',
  'Quicksand',
  'Open Sans',
  'Lato',
  'Josefin Sans',
  'Space Grotesk',
  'Bricolage Grotesque',
  // Classic serif
  'Playfair Display',
  'Lora',
  'Fraunces',
  'Merriweather',
  'EB Garamond',
  'Cormorant Garamond',
  'Roboto Slab',
  // Display
  'Oswald',
  'Cinzel',
] as const;
export type SiteFont = (typeof SITE_FONTS)[number];
const SERIFS: readonly SiteFont[] = [
  'Playfair Display',
  'Lora',
  'Fraunces',
  'Merriweather',
  'EB Garamond',
  'Cormorant Garamond',
  'Roboto Slab',
];
/** "Rubik · modern", "Lora · classic serif", "Cinzel · display" for font pickers. */
export const fontLabel = (f: SiteFont) =>
  `${f} · ${SERIFS.includes(f) ? 'classic serif' : f === 'Oswald' || f === 'Cinzel' ? 'display' : 'modern'}`;
/** Any font works for headings and for text; the two names stay for older code. */
export const HEADING_FONTS = SITE_FONTS;
export const BODY_FONTS = SITE_FONTS;
/** Text size of the whole website (Prompt 34). */
export const TEXT_SCALES = ['sm', 'md', 'lg'] as const;
export const TEXT_SCALE_PERCENT: Record<(typeof TEXT_SCALES)[number], number> = {
  sm: 93.75,
  md: 100,
  lg: 106.25,
};

export const tenantThemeSchema = z.object({
  colors: z.object({
    primary: hexColor,
    secondary: hexColor,
    accent: hexColor,
    background: hexColor,
    surface: hexColor,
    text: hexColor,
    mutedText: hexColor,
  }),
  button: z.object({
    radius: z.enum(['none', 'sm', 'md', 'lg', 'full']),
    style: z.enum(['solid', 'outline', 'soft']),
    shine: z.boolean(),
  }),
  font: z.object({
    heading: z.enum(HEADING_FONTS),
    body: z.enum(BODY_FONTS),
    /** Prompt 34; absent = 'md'. */
    scale: z.enum(TEXT_SCALES).optional(),
  }),
  layout: z.object({
    menuStyle: z.enum(['grid', 'list', 'cards']),
    heroStyle: z.enum(['image', 'split', 'minimal']),
    showVegFilter: z.boolean(),
    /** Prompt 34; absent = 'outline'. */
    cardStyle: z.enum(['outline', 'flat', 'shadow']).optional(),
    /** Prompt 34: the mobile hub (default) or the classic hero page. */
    homeStyle: z.enum(['hub', 'classic']).optional(),
  }),
  hero: z.object({
    title: z.string().trim().min(1, 'Hero title is required').max(80),
    subtitle: z.string().trim().max(160),
    imageUrl: httpUrl.optional(),
  }),
  logoUrl: httpUrl.optional(),
  /** Website sections, navbar and footer (section editor). Absent = defaultSite(). */
  site: siteSchema.optional(),
});
export type TenantTheme = z.infer<typeof tenantThemeSchema>;

// ---------- contrast (WCAG 2.x): helpers live in color.ts ----------

import { contrastRatio, MIN_TEXT_CONTRAST, readableTextOn } from './color';
export { contrastRatio, MIN_TEXT_CONTRAST, readableTextOn, relativeLuminance } from './color';

export type ContrastWarning = { pair: string; ratio: number; min: number; message: string };

/** Pairs a customer actually reads; anything under 4.5:1 is reported (saving still works). */
export function checkThemeContrast(theme: TenantTheme): ContrastWarning[] {
  const c = theme.colors;
  const pairs: [string, string, string, string][] = [
    ['text/background', c.text, c.background, 'Body text on the page background'],
    ['text/surface', c.text, c.surface, 'Text on cards'],
    ['mutedText/background', c.mutedText, c.background, 'Secondary text on the page background'],
    ['mutedText/surface', c.mutedText, c.surface, 'Secondary text on cards'],
    [
      'buttonLabel/primary',
      readableTextOn(c.primary),
      c.primary,
      'Button label on the primary color',
    ],
  ];
  return pairs.flatMap(([pair, fg, bg, what]) => {
    const ratio = Math.round(contrastRatio(fg, bg) * 100) / 100;
    return ratio < MIN_TEXT_CONTRAST
      ? [
          {
            pair,
            ratio,
            min: MIN_TEXT_CONTRAST,
            message: `${what} is hard to read (${ratio}:1, needs ${MIN_TEXT_CONTRAST}:1)`,
          },
        ]
      : [];
  });
}

// ---------- presets (Part 8) ----------

export type ThemePresetId =
  | 'cyan-fresh'
  | 'spice-red'
  | 'cafe-brown'
  | 'midnight-gold'
  | 'leaf-green'
  | 'minimal-mono'
  // Prompt 34: calm, professional palettes with one or two colours.
  | 'saffron-cream'
  | 'teal-calm'
  | 'navy-classic'
  | 'olive-bistro';

const defaultHero = { title: 'Welcome', subtitle: 'Fresh food, made to order.' };

type ThemePreset = { id: ThemePresetId; name: string; theme: TenantTheme };
type CalmPresetId = 'saffron-cream' | 'teal-calm' | 'navy-classic' | 'olive-bistro';

const CLASSIC_PRESETS: Record<Exclude<ThemePresetId, CalmPresetId>, ThemePreset> = {
  'cyan-fresh': {
    id: 'cyan-fresh',
    name: 'Cyan Fresh',
    theme: {
      colors: {
        primary: '#06B6D4',
        secondary: '#0E7490',
        accent: '#F59E0B',
        background: '#FFFFFF',
        surface: '#F8FAFC',
        text: '#0F172A',
        mutedText: '#64748B',
      },
      button: { radius: 'full', style: 'solid', shine: true },
      font: { heading: 'Poppins', body: 'Inter' },
      layout: { menuStyle: 'cards', heroStyle: 'image', showVegFilter: true },
      hero: defaultHero,
    },
  },
  'spice-red': {
    id: 'spice-red',
    name: 'Spice Red',
    theme: {
      colors: {
        primary: '#DC2626',
        secondary: '#7F1D1D',
        accent: '#F59E0B',
        background: '#FFFBF5',
        surface: '#FFF1E6',
        text: '#1C1917',
        mutedText: '#57534E',
      },
      button: { radius: 'md', style: 'solid', shine: true },
      font: { heading: 'Montserrat', body: 'Open Sans' },
      layout: { menuStyle: 'grid', heroStyle: 'image', showVegFilter: true },
      hero: defaultHero,
    },
  },
  'cafe-brown': {
    id: 'cafe-brown',
    name: 'Café Brown',
    theme: {
      colors: {
        primary: '#7C4A2D',
        secondary: '#3F2A1E',
        accent: '#D4A373',
        background: '#FAF6F1',
        surface: '#F1E8DC',
        text: '#2B1D14',
        mutedText: '#6B5444',
      },
      button: { radius: 'lg', style: 'soft', shine: true },
      font: { heading: 'Playfair Display', body: 'Lato' },
      layout: { menuStyle: 'list', heroStyle: 'split', showVegFilter: true },
      hero: defaultHero,
    },
  },
  'midnight-gold': {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    theme: {
      colors: {
        primary: '#D4AF37',
        secondary: '#1E293B',
        accent: '#F59E0B',
        background: '#0B1120',
        surface: '#111827',
        text: '#F8FAFC',
        mutedText: '#94A3B8',
      },
      button: { radius: 'sm', style: 'outline', shine: true },
      font: { heading: 'Playfair Display', body: 'Inter' },
      layout: { menuStyle: 'cards', heroStyle: 'image', showVegFilter: true },
      hero: defaultHero,
    },
  },
  'leaf-green': {
    id: 'leaf-green',
    name: 'Leaf Green',
    theme: {
      colors: {
        primary: '#16A34A',
        secondary: '#14532D',
        accent: '#FACC15',
        background: '#FFFFFF',
        surface: '#F0FDF4',
        text: '#052E16',
        mutedText: '#4B5563',
      },
      button: { radius: 'full', style: 'solid', shine: true },
      font: { heading: 'Poppins', body: 'Open Sans' },
      layout: { menuStyle: 'grid', heroStyle: 'split', showVegFilter: true },
      hero: defaultHero,
    },
  },
  'minimal-mono': {
    id: 'minimal-mono',
    name: 'Minimal Mono',
    theme: {
      colors: {
        primary: '#111827',
        secondary: '#374151',
        accent: '#6B7280',
        background: '#FFFFFF',
        surface: '#F9FAFB',
        text: '#111827',
        mutedText: '#6B7280',
      },
      button: { radius: 'none', style: 'outline', shine: false },
      font: { heading: 'Inter', body: 'Inter' },
      layout: { menuStyle: 'list', heroStyle: 'minimal', showVegFilter: true },
      hero: defaultHero,
    },
  },
};

const calm = (
  id: ThemePresetId,
  name: string,
  colors: TenantTheme['colors'],
  heading: (typeof HEADING_FONTS)[number],
  body: (typeof BODY_FONTS)[number],
): ThemePreset => ({
  id,
  name,
  theme: {
    colors,
    button: { radius: 'lg', style: 'solid', shine: false },
    font: { heading, body },
    layout: {
      menuStyle: 'list',
      heroStyle: 'image',
      showVegFilter: true,
      cardStyle: 'shadow',
      homeStyle: 'hub',
    },
    hero: defaultHero,
  },
});
export const THEME_PRESETS: Record<ThemePresetId, ThemePreset> = {
  ...CLASSIC_PRESETS,
  'saffron-cream': calm(
    'saffron-cream',
    'Saffron Cream',
    {
      primary: '#F2B21B',
      secondary: '#1F2937',
      accent: '#F2B21B',
      background: '#FFFBF3',
      surface: '#FFFFFF',
      text: '#1F2937',
      mutedText: '#6B6457',
    },
    'Plus Jakarta Sans',
    'Plus Jakarta Sans',
  ),
  'teal-calm': calm(
    'teal-calm',
    'Teal Calm',
    {
      primary: '#0F766E',
      secondary: '#134E4A',
      accent: '#0F766E',
      background: '#F7FAF9',
      surface: '#FFFFFF',
      text: '#10201E',
      mutedText: '#5B6B68',
    },
    'Outfit',
    'DM Sans',
  ),
  'navy-classic': calm(
    'navy-classic',
    'Navy Classic',
    {
      primary: '#1E3A8A',
      secondary: '#B45309',
      accent: '#B45309',
      background: '#F8FAFC',
      surface: '#FFFFFF',
      text: '#0F172A',
      mutedText: '#55607A',
    },
    'Fraunces',
    'Manrope',
  ),
  'olive-bistro': calm(
    'olive-bistro',
    'Olive Bistro',
    {
      primary: '#4D5B23',
      secondary: '#7C2D12',
      accent: '#4D5B23',
      background: '#FAF8F2',
      surface: '#FFFFFF',
      text: '#1C1C17',
      mutedText: '#5F5D52',
    },
    'Raleway',
    'Nunito',
  ),
};

export const DEFAULT_THEME_PRESET: ThemePresetId = 'cyan-fresh';
