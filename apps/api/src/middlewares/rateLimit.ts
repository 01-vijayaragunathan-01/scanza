import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { env } from '../config/env';
import { fail } from '../utils/response';

/** Builds a rate limiter that answers with the unified error shape. Reused for per-route limits later. */
export function createRateLimiter(options: Partial<Options> = {}) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      fail(res, 429, 'RATE_LIMITED', 'Too many requests, please slow down');
    },
    ...options,
  });
}

/** Global per-IP limit. Health checks are exempt so uptime monitors never trip it. */
export const globalRateLimit = createRateLimiter({
  skip: (req) => req.path === '/api/v1/health',
});

/** Login: 5 attempts per minute per IP + email (RENZA.md Prompt 4). */
export const loginRateLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 5,
  keyGenerator: (req) => {
    const body = req.body as { email?: unknown } | undefined;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    return `${ipKeyGenerator(req.ip ?? '')}|${email}`;
  },
  handler: (_req, res) => {
    fail(res, 429, 'RATE_LIMITED', 'Too many login attempts. Try again in a minute.');
  },
});
