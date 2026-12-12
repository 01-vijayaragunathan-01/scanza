import { z } from 'zod';

/** Subdomains that can never be a restaurant slug (SCANZAA.md Prompt 6). */
export const RESERVED_SLUGS = [
  'www',
  'app',
  'api',
  'admin',
  'mail',
  'static',
  'cdn',
  'scanzaa',
] as const;

export const SLUG_MIN = 3;
export const SLUG_MAX = 40;

/**
 * a-z, 0-9 and single hyphens between them (a slug is a DNS label: {slug}.scanzaa.in, so it
 * can't start or end with "-"). 3–40 chars.
 */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type SlugProblem = 'invalid' | 'reserved';

/** Why a slug can't be used (format/reserved only — availability needs the database). */
export function slugProblem(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX || !SLUG_PATTERN.test(slug))
    return 'invalid';
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) return 'reserved';
  return null;
}

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(SLUG_MIN, `At least ${SLUG_MIN} characters`)
  .max(SLUG_MAX, `At most ${SLUG_MAX} characters`)
  .regex(
    SLUG_PATTERN,
    'Use lowercase letters, numbers and single hyphens (not at the start or end)',
  )
  .refine((s) => slugProblem(s) !== 'reserved', { message: 'This address is reserved' });

/** Turns a restaurant name into a slug suggestion ("Café Mocha & Co" → "cafe-mocha-and-co"). */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
  if (slug.length >= SLUG_MIN && !slugProblem(slug)) return slug;
  return slug.length > 0 ? `${slug}-restaurant`.slice(0, SLUG_MAX) : 'restaurant';
}
