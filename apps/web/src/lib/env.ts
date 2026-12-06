/** Public (browser-visible) settings. NEXT_PUBLIC_* values are inlined at build time. */
export const publicEnv = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000',
  rootDomain: process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'localhost:3000',
  appHost: process.env.NEXT_PUBLIC_APP_HOST ?? 'app.localhost:3000',
} as const;
