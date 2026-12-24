/** Public (browser-visible) settings. NEXT_PUBLIC_* values are inlined at build time. */
const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'localhost:3000';
const appHost = process.env.NEXT_PUBLIC_APP_HOST ?? 'app.localhost:3000';
/** Local hosts are served over http; everything else over https. */
const protocol = /^(localhost|127\.0\.0\.1|[^/]*\.localhost)(:\d+)?$/.test(rootDomain)
  ? 'http'
  : 'https';

export const publicEnv = {
  /** Relative (/api/v1) in dev: the Next server proxies it to the API, see next.config.ts. */
  apiUrl: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  /** undefined = same origin as the page (through the dev proxy). */
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL || undefined,
  rootDomain,
  appHost,
  /** Marketing site origin, e.g. https://scanzaa.in */
  siteUrl: `${protocol}://${rootDomain}`,
  /** Dashboard origin, e.g. https://app.scanzaa.in */
  appUrl: `${protocol}://${appHost}`,
} as const;

/** "https://anandham.scanzaa.in/staff": where a restaurant's staff sign in (2026-12-24). */
export const staffLoginUrl = (slug: string) => `${protocol}://${slug}.${rootDomain}/staff`;
