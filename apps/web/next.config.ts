import type { NextConfig } from 'next';

/** Where the Next server reaches the API (server-only). */
const apiInternalUrl = (process.env.API_INTERNAL_URL || 'http://localhost:4000').replace(/\/$/, '');

const nextConfig: NextConfig = {
  // socket.io polls /socket/?EIO=…; the default trailing-slash redirect would break it. middleware.ts
  // does the redirect for page routes instead.
  skipTrailingSlashRedirect: true,
  /**
   * Same-origin API in dev: the browser calls /api/v1 on whichever host it is on (app.localhost:3000), so the
   * API's httpOnly cookies are stored for that host and sent back on page loads (server-side guards).
   * `*.localhost` hosts are separate sites to the browser, so cookies on localhost:4000 would never reach them.
   * In production NEXT_PUBLIC_API_URL points at https://api.renza.in and these rewrites go unused.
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
