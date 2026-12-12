import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { env } from '../config/env';
import { named } from '../utils/named';
import { fail } from '../utils/response';

/** Builds a rate limiter that answers with the unified error shape. Reused for per-route limits later. */
export function createRateLimiter(options: Partial<Options> = {}) {
  const limiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      fail(res, 429, 'RATE_LIMITED', 'Too many requests, please slow down');
    },
    ...options,
  });
  return named('rateLimit', limiter);
}

/**
 * Public reads (restaurant + menu): 120 a minute per IP and restaurant. The tenant site's server forwards the
 * guest's X-Forwarded-For on the restaurant read; its cached menu refreshes come from its own address, and
 * keying by restaurant too keeps those (about two a minute per site) from sharing one bucket across all sites.
 */
export const publicReadLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 120,
  keyGenerator: (req) => {
    const slug = typeof req.params.slug === 'string' ? req.params.slug.slice(0, 80) : '';
    return `${ipKeyGenerator(req.ip ?? '')}|${slug}`;
  },
});

/** Landing-page demo requests: 5 per 10 minutes per IP (a person sends one; this only slows scripts). */
export const publicLeadLimit = createRateLimiter({
  windowMs: 10 * 60_000,
  limit: 5,
  handler: (_req, res) => {
    fail(res, 429, 'RATE_LIMITED', 'Too many requests. Please try again in a few minutes.');
  },
});

/** Global per-IP limit. Health checks are exempt so uptime monitors never trip it. */
export const globalRateLimit = createRateLimiter({
  skip: (req) => req.path === '/api/v1/health',
});

/** Login: 5 attempts per minute per IP + email (SCANZAA.md Prompt 4). */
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
