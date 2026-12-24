import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { can, type AuthMe, type Permission, type StaffSiteDto } from '@scanzaa/shared';
import { canSee, restaurantAccess, restaurantNav } from '@/components/dashboard/nav';
import { PATH_HEADER, SITE_HEADER, withNext } from './session';

/**
 * Server-side session checks for layouts and pages (SCANZAA.md Prompt 14: "route guards in layouts via /auth/me
 * with cookies"). Server Components only: uses next/headers.
 */

const API_BASE = `${(process.env.API_INTERNAL_URL || 'http://localhost:4000').replace(/\/$/, '')}/api/v1`;
const ACCESS_COOKIE = 'scanzaa_at';

export type ServerSession =
  | { status: 'ok'; me: AuthMe }
  /** No access cookie: never signed in, or the 15-minute token lapsed (the refresh cookie may still work). */
  | { status: 'none' }
  | { status: 'expired' }
  /** Cookie present but rejected (disabled account, bad token). */
  | { status: 'denied' };

type Envelope<T> =
  { success: true; data: T } | { success: false; error: { code: string; message: string } };

/**
 * GET an API path as the signed-in user, forwarding the access cookie and the client IP (so the API's rate
 * limits and activity log see the visitor, not the Next server). Returns the HTTP status and envelope.
 */
export async function serverApi<T>(
  path: string,
): Promise<{ status: number; body: Envelope<T> | null }> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  const incoming = await headers();
  const forwardedFor = incoming.get('x-forwarded-for');

  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      accept: 'application/json',
      ...(token ? { cookie: `${ACCESS_COOKIE}=${token}` } : {}),
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  return { status: res.status, body };
}

/** Who is signed in, once per request (React cache: layout + page share the call). */
export const getSession = cache(async (): Promise<ServerSession> => {
  const jar = await cookies();
  if (!jar.get(ACCESS_COOKIE)?.value) return { status: 'none' };

  const { status, body } = await serverApi<AuthMe>('/auth/me');
  if (body?.success) return { status: 'ok', me: body.data };
  if (status === 401) {
    return body && !body.success && body.error.code === 'TOKEN_EXPIRED'
      ? { status: 'expired' }
      : { status: 'denied' };
  }
  throw new Error(`Session check failed (HTTP ${status})`);
});

/**
 * On a restaurant's own host (its staff sign-in and dashboard, 2026-12-24): its name and logo. null on the app host.
 * Throws notFound for an unknown restaurant.
 */
export const getStaffSite = cache(async (): Promise<StaffSiteDto | null> => {
  const slug = (await headers()).get(SITE_HEADER);
  if (!slug) return null;
  const { body } = await serverApi<StaffSiteDto>(
    `/public/restaurants/${encodeURIComponent(slug)}/staff`,
  );
  if (!body?.success) notFound();
  return body.data;
});

/** The current page path (set by middleware.ts), for ?next=. */
export async function currentPath(): Promise<string> {
  return (await headers()).get(PATH_HEADER) ?? '/home';
}

/**
 * For every page behind login. No/expired access token → /refresh (tries the refresh cookie, then /login);
 * rejected → /login; must change password → /change-password (unless this is that page).
 */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<AuthMe> {
  const session = await getSession();
  const path = await currentPath();
  if (session.status === 'none' || session.status === 'expired')
    redirect(withNext('/refresh', path));
  if (session.status === 'denied') redirect(withNext('/login', path));
  if (session.me.mustChangePassword && !opts.allowPasswordChange) {
    redirect(withNext('/change-password', path));
  }
  return session.me;
}

/** Restaurant name for a platform admin opening a restaurant they're not a member of. */
export async function getRestaurantName(restaurantId: string): Promise<string> {
  const { body } = await serverApi<{ name: string }>(
    `/restaurants/${encodeURIComponent(restaurantId)}`,
  );
  if (!body?.success) notFound();
  return body.data.name;
}

/** Signed-in platform user who has `permission` (Part 5 matrix)? Pages show "no access" when false. */
export async function requirePlatformPermission(permission: Permission): Promise<boolean> {
  const me = await requireUser();
  return can(me.platformRole, permission);
}

/**
 * For /r/[restaurantId]/<segment> pages: 404 for people outside the restaurant (ids can't be probed);
 * `allowed` false means a member without permission for this section (render <NoAccess />).
 */
export async function restaurantSection(restaurantId: string, segment: string) {
  const me = await requireUser();
  const access = restaurantAccess(me, restaurantId);
  const item = restaurantNav.find((i) => i.segment === segment);
  if (!access || !item) notFound();
  return { me, access, item, allowed: canSee(item, access.roles) };
}
