import type { AuthMe } from '@scanzaa/shared';

/**
 * Session helpers shared by server pages and client forms (no server-only imports here).
 */

/** Request header middleware.ts sets on the app host: the page path + query, for building ?next=. */
export const PATH_HEADER = 'x-scanzaa-path';
/** Set by middleware.ts on a restaurant's own host: its slug (staff sign-in and dashboard live there). */
export const SITE_HEADER = 'x-scanzaa-site';

/**
 * Where a signed-in user starts (SCANZAA.md Prompt 14): platform team → /dashboard; restaurant staff with one
 * restaurant → /r/{id}; several restaurants (or none yet) → the picker, which also explains "no access".
 */
export function homePathFor(me: AuthMe): string {
  // Staff signed in on their restaurant's website stay with that restaurant.
  if (me.site) return `/r/${me.site.restaurantId}`;
  if (me.platformRole) return '/dashboard';
  if (me.memberships.length === 1) return `/r/${me.memberships[0]!.restaurantId}`;
  return '/select-restaurant';
}

/** Pages a ?next= must never point at (they would loop or make no sense after signing in). */
const NOT_NEXT = ['/login', '/refresh', '/change-password'];

/**
 * A same-site path from ?next=, or the fallback. Blocks open redirects ("//evil.com", "/\\evil.com",
 * "https://…") and auth pages.
 */
export function safeNext(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback;
  }
  const path = next.split(/[?#]/)[0]!;
  if (NOT_NEXT.some((p) => path === p || path.startsWith(`${p}/`))) return fallback;
  return next;
}

/** "/change-password?next=…" etc. */
export const withNext = (path: string, next: string) => `${path}?next=${encodeURIComponent(next)}`;

/** Where to go right after a successful login (or when an already signed-in user opens /login). */
export function afterLoginPath(me: AuthMe, next: string | null | undefined): string {
  const target = safeNext(next, homePathFor(me));
  return me.mustChangePassword ? withNext('/change-password', target) : target;
}

export const PLATFORM_ROLE_LABEL = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  SALES_EXECUTIVE: 'Sales Executive',
} as const;

export const RESTAURANT_ROLE_LABEL = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  WAITER: 'Waiter',
  CHEF: 'Chef',
  CASHIER: 'Cashier',
} as const;
