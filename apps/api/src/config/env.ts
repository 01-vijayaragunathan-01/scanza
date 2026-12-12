import { z } from 'zod';

/**
 * Validated environment (SCANZAA.md Part 11). Fails fast at startup on missing/invalid vars.
 *
 * REDIS_URL stays optional until Prompt 11 needs it. Seed vars are read only by prisma/seed.ts.
 */
const csv = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  ROOT_DOMAIN: z.string().min(1),
  CORS_ORIGINS: csv,
  TENANT_URL_TEMPLATE: z.string().includes('{slug}'),
  /** Express "trust proxy" setting. "loopback" = trust Nginx on the same machine only. */
  TRUST_PROXY: z.string().default('loopback'),

  /** Global rate limit: max requests per IP per window. */
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),

  /** Neon pooled URL (host has -pooler; add connection_limit=5, NOT pgbouncer=true — see README). */
  DATABASE_URL: z.string().startsWith('postgres'),
  /**
   * Ping the database every N seconds so Neon doesn't suspend while the app is in use (the first request after a
   * suspend waits 1–2 s for it to wake up). 0 = off. Default: 240 in development, off otherwise. On Neon's free
   * plan, keeping a compute awake 24/7 uses more compute hours than the plan includes: enable in production
   * only on a paid plan (or turn off autosuspend in Neon instead).
   */
  DB_KEEPALIVE_SECONDS: z.coerce.number().int().min(0).optional(),
  /** Neon direct URL, used by Prisma Migrate. */
  DIRECT_DATABASE_URL: z.string().startsWith('postgres'),
  /** HS256 secret for access JWTs. Generate: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))" */
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** HMAC key used to hash refresh tokens before storing them. */
  JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  /** Cookie domain shared by all subdomains, e.g. .scanzaa.in (prod). Empty = host-only (dev: browsers reject .localhost). */
  COOKIE_DOMAIN: optionalString,
  REDIS_URL: optionalString,
  /** Folder for uploaded images (Nginx serves it in production; the API serves it outside production). */
  UPLOAD_DIR: z.string().default('./uploads'),
  /** Public base URL of UPLOAD_DIR, e.g. https://scanzaa.in/uploads (no trailing slash needed). */
  UPLOAD_PUBLIC_URL: z.url().transform((v) => v.replace(/\/+$/, '')),
  /**
   * Email of the sales executive who gets demo requests from the landing page. Empty = the active sales
   * executive with the fewest open leads (or, if there are none, the first Super Admin).
   */
  PUBLIC_LEAD_ASSIGNEE_EMAIL: optionalString,
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    // Logger depends on env, so print directly and exit.
    console.error(`[scanzaa-api] Invalid environment variables:\n${lines.join('\n')}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
