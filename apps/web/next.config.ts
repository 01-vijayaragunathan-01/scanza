import type { NextConfig } from 'next';

/** Where the Next server reaches the API (server-only). */
const apiInternalUrl = (process.env.API_INTERNAL_URL || 'http://localhost:4000').replace(/\/$/, '');

/**
 * Baseline security headers on every page (Prompt 20; SECURITY.md). No full script CSP yet: Next's inline
 * bootstrap scripts need per-request nonces (known gap). frame-ancestors stops other sites framing the dashboards.
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  // A second build (e.g. a production preview while `npm run dev` runs) can use its own folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  // Image qualities in use (hero 70, faint section photos 45, default 75); required from Next.js 16.
  images: { qualities: [45, 70, 75] },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  // socket.io polls /socket/?EIO=…; the default trailing-slash redirect would break it. middleware.ts
  // does the redirect for page routes instead.
  skipTrailingSlashRedirect: true,
  /**
   * Same-origin API in dev: the browser calls /api/v1 on whichever host it is on (app.localhost:3000), so the
   * API's httpOnly cookies are stored for that host and sent back on page loads (server-side guards).
   * `*.localhost` hosts are separate sites to the browser, so cookies on localhost:4000 would never reach them.
   * In production NEXT_PUBLIC_API_URL points at https://api.scanzaa.in and these rewrites go unused.
   */
  async rewrites() {
    return [
      { source: '/api/v1/:path*', destination: `${apiInternalUrl}/api/v1/:path*` },
      // socket.io only answers on "/socket/" (with the slash); ":path*" alone would drop it.
      { source: '/socket/', destination: `${apiInternalUrl}/socket/` },
      { source: '/socket/:path+', destination: `${apiInternalUrl}/socket/:path+` },
      { source: '/uploads/:path*', destination: `${apiInternalUrl}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
