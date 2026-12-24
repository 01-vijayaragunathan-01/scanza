import { NextResponse, type NextRequest } from 'next/server';
import { slugProblem } from '@scanzaa/shared';
import { publicEnv } from '@/lib/env';
import { PATH_HEADER, SITE_HEADER } from '@/lib/session';

/**
 * Host routing (SCANZAA.md Part 4):
 *  - scanzaa.in / www.scanzaa.in      → marketing pages (dashboard paths redirect to app.scanzaa.in)
 *  - app.scanzaa.in                 → dashboards; "/" goes to /home (sends each user to their start page)
 *  - {slug}.scanzaa.in              → rewritten to /sites/{slug}/… (tenant site); its staff sign in at /staff and
 *                                    use the restaurant dashboard there (/r/…, the same pages as on the app host)
 * In dev the same rules run on localhost:3000, app.localhost:3000 and {slug}.localhost:3000.
 * Custom domains (Restaurant.customDomain) come later; unknown hosts get the marketing site for now.
 */

/** Paths that only exist on the app host. */
const APP_PATHS = [
  '/login',
  '/refresh',
  '/home',
  '/change-password',
  '/select-restaurant',
  '/account',
  '/dashboard',
  '/r',
];
const isAppPath = (p: string) => APP_PATHS.some((a) => p === a || p.startsWith(`${a}/`));

/**
 * App pages a restaurant's own host also serves, for its staff (2026-12-24): they sign in there, never on the app host.
 * The API ties such a session to that restaurant.
 */
const STAFF_PATHS = ['/login', '/refresh', '/home', '/change-password', '/account', '/r'];
const isStaffPath = (p: string) => STAFF_PATHS.some((a) => p === a || p.startsWith(`${a}/`));

const normalize = (host: string) => host.toLowerCase().replace(/^www\./, '');

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // Trailing-slash redirect (turned off globally in next.config.ts so socket.io polling works).
  if (pathname.length > 1 && pathname.endsWith('/')) {
    // A plain URL: NextURL would put the slash back when formatting.
    const url = new URL(req.url);
    url.pathname = pathname.replace(/\/+$/, '');
    return NextResponse.redirect(url, 308);
  }

  const host = normalize(req.headers.get('host') ?? '');
  const rootHost = normalize(publicEnv.rootDomain);
  const appHost = normalize(publicEnv.appHost);

  // The tenant folder is internal: only reachable through a subdomain rewrite.
  const internalSites = pathname === '/sites' || pathname.startsWith('/sites/');

  if (host === appHost) {
    if (internalSites) return notFound(req);
    if (pathname === '/') return NextResponse.redirect(new URL('/home', req.url));
    const headers = new Headers(req.headers);
    headers.set(PATH_HEADER, pathname + search);
    headers.delete(SITE_HEADER); // only the middleware says which restaurant a host belongs to
    return NextResponse.next({ request: { headers } });
  }

  const sub = subdomainOf(host, rootHost);
  if (sub) {
    if (slugProblem(sub)) return notFound(req); // bad format, or reserved (www, api, admin…)
    // Staff: "/staff" is the easy address to give out; it shows the sign-in page (or the dashboard once signed in).
    const staffEntry = pathname === '/staff';
    if (staffEntry || isStaffPath(pathname)) {
      const headers = new Headers(req.headers);
      headers.set(PATH_HEADER, pathname + search);
      headers.set(SITE_HEADER, sub);
      if (staffEntry) {
        const url = req.nextUrl.clone();
        url.pathname = '/login';
        return NextResponse.rewrite(url, { request: { headers } });
      }
      return NextResponse.next({ request: { headers } });
    }
    // The Scanzaa team's pages don't exist on a restaurant's host.
    if (isAppPath(pathname)) return NextResponse.redirect(new URL('/staff', req.url));
    const url = req.nextUrl.clone();
    url.pathname = `/sites/${sub}${pathname === '/' ? '' : pathname}`;
    return NextResponse.rewrite(url);
  }

  // Marketing host (and unknown hosts until custom domains exist).
  if (internalSites) return notFound(req);
  if (isAppPath(pathname)) {
    return NextResponse.redirect(new URL(pathname + search, publicEnv.appUrl));
  }
  return NextResponse.next();
}

/** "demo" for demo.scanzaa.in (or demo.localhost:3000); null for the root host itself or other hosts. */
function subdomainOf(host: string, rootHost: string): string | null {
  if (!host.endsWith(`.${rootHost}`)) return null;
  const sub = host.slice(0, -(rootHost.length + 1));
  return sub.includes('.') ? null : sub;
}

/** Render the app's 404 page (no route lives at this path). */
function notFound(req: NextRequest) {
  return NextResponse.rewrite(new URL('/__not-found', req.url));
}

export const config = {
  // Skip Next internals, the API proxy paths and static files with an extension (favicon, images).
  matcher: ['/((?!_next/|api/|socket/|uploads/|.*\\.[a-zA-Z0-9]+$).*)'],
};
