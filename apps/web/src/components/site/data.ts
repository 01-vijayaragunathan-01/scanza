import { headers } from 'next/headers';
import { cache } from 'react';
import type { PublicMenuDto, PublicRestaurantDto } from '@scanzaa/shared';

/**
 * Server-side reads for the tenant site (no cookies: these are public endpoints).
 * - The restaurant is read fresh on every page view (one indexed lookup, shared by layout / page / metadata via
 *   React `cache`). It can't use Next's fetch cache: that only stores successful responses, so after a
 *   restaurant is suspended its 404 would never replace the cached copy and the site would stay up. Fresh reads
 *   also make theme and status changes show at once.
 * - The menu is cached for SITE_REVALIDATE_SECONDS: sold-out changes arrive live over the socket anyway, and a
 *   suspended restaurant is already stopped by the layout.
 */
const API_BASE = `${(process.env.API_INTERNAL_URL || 'http://localhost:4000').replace(/\/$/, '')}/api/v1`;
export const SITE_REVALIDATE_SECONDS = 30;

export type PublicResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      code: 'NOT_FOUND' | 'RESTAURANT_UNAVAILABLE' | 'RESTAURANT_NOT_PUBLISHED' | 'ERROR';
    };

async function publicGet<T>(path: string, cacheFor: number | null): Promise<PublicResult<T>> {
  try {
    // Fresh reads pass on the guest's address so the API's per-IP limits see the guest, not this server.
    // Cached reads must not: Next keys its fetch cache on the headers, so it would cache once per visitor.
    const forwardedFor = cacheFor === null ? (await headers()).get('x-forwarded-for') : null;
    const res = await fetch(`${API_BASE}${path}`, {
      ...(cacheFor === null ? { cache: 'no-store' as const } : { next: { revalidate: cacheFor } }),
      headers: {
        accept: 'application/json',
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
    });
    const body = (await res.json().catch(() => null)) as
      { success: true; data: T } | { success: false; error: { code: string } } | null;
    if (res.ok && body?.success) return { ok: true, data: body.data };
    const code = body && !body.success ? body.error.code : '';
    return {
      ok: false,
      status: res.status,
      code:
        code === 'RESTAURANT_UNAVAILABLE' || code === 'RESTAURANT_NOT_PUBLISHED'
          ? code
          : res.status === 404
            ? 'NOT_FOUND'
            : 'ERROR',
    };
  } catch {
    return { ok: false, status: 503, code: 'ERROR' };
  }
}

/** GET /public/restaurants/:slug (deduped per request: layout, page and metadata share it). */
export const getSiteRestaurant = cache((slug: string) =>
  publicGet<PublicRestaurantDto>(`/public/restaurants/${encodeURIComponent(slug)}`, null),
);

/** GET /public/restaurants/:slug/menu — active categories, live dishes, sold-out ones included. */
export const getSiteMenu = cache((slug: string) =>
  publicGet<PublicMenuDto>(
    `/public/restaurants/${encodeURIComponent(slug)}/menu`,
    SITE_REVALIDATE_SECONDS,
  ),
);
