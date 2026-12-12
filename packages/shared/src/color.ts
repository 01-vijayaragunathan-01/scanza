/**
 * WCAG 2.x colour contrast helpers. No zod import: browser bundles can load these alone via
 * `@scanzaa/shared/color` without pulling in every schema. Also re-exported from the package root.
 */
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
