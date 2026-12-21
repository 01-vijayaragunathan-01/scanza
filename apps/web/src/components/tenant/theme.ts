import type { CSSProperties } from 'react';
import { contrastRatio, MIN_TEXT_CONTRAST, readableTextOn } from '@scanzaa/shared/color';
import type { TenantTheme } from '@scanzaa/shared';
import { FONT_STACK } from './fonts';

const RADIUS: Record<TenantTheme['button']['radius'], string> = {
  none: '0px',
  sm: '0.375rem',
  md: '0.625rem',
  lg: '1rem',
  full: '9999px',
};

/** Blend two #RRGGBB colours (`amount` of `a`). */
export function mixHex(a: string, b: string, amount: number): string {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((pa >> shift) & 255) * amount + ((pb >> shift) & 255) * (1 - amount));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** `preferred` if it reads on `bg` (≥ 4.5:1), otherwise `fallback`. */
const readable = (preferred: string, fallback: string, bg: string) =>
  contrastRatio(preferred, bg) >= MIN_TEXT_CONTRAST ? preferred : fallback;

/**
 * Theme → CSS variables (`--t-*`) and data attributes for a tenant root (SCANZAA.md Rule 20: tenant pages use only
 * these tokens). Derived colours keep text readable: e.g. outline buttons use the primary colour for their label
 * only when it passes 4.5:1 on the page background.
 */
export function tenantRootProps(theme: TenantTheme): {
  style: CSSProperties;
  'data-btn-style': TenantTheme['button']['style'];
  'data-btn-shine': 'true' | 'false';
  'data-card-style': 'outline' | 'flat' | 'shadow';
} {
  const c = theme.colors;
  const primarySoft = mixHex(c.primary, c.surface, 0.16);
  const vars: Record<string, string> = {
    '--t-primary': c.primary,
    '--t-on-primary': readableTextOn(c.primary),
    '--t-primary-hover': mixHex(
      c.primary,
      readableTextOn(c.primary) === '#FFFFFF' ? '#000000' : '#FFFFFF',
      0.86,
    ),
    '--t-primary-text': readable(c.primary, c.text, c.background),
    '--t-primary-soft': primarySoft,
    '--t-primary-soft-text': readable(c.primary, c.text, primarySoft),
    '--t-secondary': c.secondary,
    '--t-on-secondary': readableTextOn(c.secondary),
    '--t-accent': c.accent,
    '--t-on-accent': readableTextOn(c.accent),
    '--t-bg': c.background,
    '--t-surface': c.surface,
    '--t-text': c.text,
    '--t-muted': c.mutedText,
    '--t-line': mixHex(c.text, c.surface, 0.12),
    '--t-radius': RADIUS[theme.button.radius],
    // Cards follow the button radius but never become pills.
    '--t-card-radius': theme.button.radius === 'full' ? '1.25rem' : RADIUS[theme.button.radius],
    '--t-font-heading': FONT_STACK[theme.font.heading],
    '--t-font-body': FONT_STACK[theme.font.body],
    // Inside a restaurant site (or its preview in a dashboard) the platform font tokens are the restaurant's own.
    '--font-heading': FONT_STACK[theme.font.heading],
    '--font-sans': FONT_STACK[theme.font.body],
  };
  return {
    style: vars as CSSProperties,
    'data-btn-style': theme.button.style,
    'data-btn-shine': theme.button.shine ? 'true' : 'false',
    'data-card-style': theme.layout.cardStyle ?? 'outline',
  };
}

/** Prices are in paise; shared with the dashboards. */
export { formatPrice } from '@/lib/format';
