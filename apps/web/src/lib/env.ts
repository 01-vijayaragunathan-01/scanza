/** Public (browser-visible) settings. NEXT_PUBLIC_* values are inlined at build time. */
const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'localhost:3000';
const appHost = process.env.NEXT_PUBLIC_APP_HOST ?? 'app.localhost:3000';
/** Local hosts are served over http; everything else over https. */
const protocol = /^(localhost|127\.0\.0\.1|[^/]*\.localhost)(:\d+)?$/.test(rootDomain)
  ? 'http'
  : 'https';

export const publicEnv = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000',
  rootDomain,
  appHost,
  /** Marketing site origin, e.g. https://renza.in */
  siteUrl: `${protocol}://${rootDomain}`,
  /** Dashboard origin, e.g. https://app.renza.in */
  appUrl: `${protocol}://${appHost}`,
} as const;
