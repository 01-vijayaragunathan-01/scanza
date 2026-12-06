import { z } from 'zod';

/** Tenant theme (RENZA.md Part 8) — stored in Restaurant.theme, injected as CSS variables. */

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a 6-digit hex color like #06B6D4');
const httpUrl = z.url({ protocol: /^https?$/, error: 'Use an http(s) URL' }).max(500);

export const HEADING_FONTS = [
  'Poppins',
  'Playfair Display',
  'Inter',
  'Lora',
  'Montserrat',
] as const;
export const BODY_FONTS = ['Inter', 'Open Sans', 'Lato'] as const;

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
  font: z.object({ heading: z.enum(HEADING_FONTS), body: z.enum(BODY_FONTS) }),
  layout: z.object({
    menuStyle: z.enum(['grid', 'list', 'cards']),
    heroStyle: z.enum(['image', 'split', 'minimal']),
    showVegFilter: z.boolean(),
  }),
  hero: z.object({
    title: z.string().trim().min(1, 'Hero title is required').max(80),
    subtitle: z.string().trim().max(160),
    imageUrl: httpUrl.optional(),
  }),
  logoUrl: httpUrl.optional(),
});
export type TenantTheme = z.infer<typeof tenantThemeSchema>;

// ---------- contrast (WCAG 2.x) ----------

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** WCAG contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Label color for a filled button: whichever of white/near-black reads better on it. */
export function readableTextOn(background: string): '#FFFFFF' | '#0F172A' {
  return contrastRatio('#FFFFFF', background) >= contrastRatio('#0F172A', background)
    ? '#FFFFFF'
    : '#0F172A';
}

export const MIN_TEXT_CONTRAST = 4.5;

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
  'cyan-fresh' | 'spice-red' | 'cafe-brown' | 'midnight-gold' | 'leaf-green' | 'minimal-mono';

const defaultHero = { title: 'Welcome', subtitle: 'Fresh food, made to order.' };

export const THEME_PRESETS: Record<
  ThemePresetId,
  { id: ThemePresetId; name: string; theme: TenantTheme }
> = {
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

export const DEFAULT_THEME_PRESET: ThemePresetId = 'cyan-fresh';
