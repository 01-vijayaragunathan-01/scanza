import cors from 'cors';
import { env, isProd } from '../config/env';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** https://scanzaa.in and any https://{sub}.scanzaa.in (tenant sites, app., api.). */
const rootDomainPattern = new RegExp(
  `^https://([a-z0-9-]+\\.)*${escapeRegex(env.ROOT_DOMAIN)}$`,
  'i',
);
/** Dev only: http://localhost:3000, http://demo.localhost:3000, http://app.localhost:3000 … */
const localhostPattern = /^http:\/\/([a-z0-9-]+\.)*localhost(:\d+)?$/i;

export function isAllowedOrigin(origin: string): boolean {
  if (env.CORS_ORIGINS.includes(origin)) return true;
  if (rootDomainPattern.test(origin)) return true;
  return !isProd && localhostPattern.test(origin);
}

export const corsMiddleware = cors({
  // Requests without Origin (curl, server-to-server, same-origin) are allowed through.
  // Disallowed origins get no CORS headers, so the browser blocks them.
  origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy'],
  maxAge: 600,
});
