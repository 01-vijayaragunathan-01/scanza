import { z } from 'zod';

/**
 * Validated environment (RENZA.md Part 11). Fails fast at startup on missing/invalid vars.
 *
 * JWT, Redis and upload vars are optional until the prompt that first needs them
 * (4: auth, 8: uploads, 11: Redis) makes them required. Seed vars are read only by prisma/seed.ts.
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

  /** Neon pooled URL (host has -pooler; add pgbouncer=true&connection_limit=5). */
  DATABASE_URL: z.string().startsWith('postgres'),
  /** Neon direct URL, used by Prisma Migrate. */
  DIRECT_DATABASE_URL: z.string().startsWith('postgres'),
  JWT_ACCESS_SECRET: optionalString,
  JWT_REFRESH_SECRET: optionalString,
  COOKIE_DOMAIN: optionalString,
  REDIS_URL: optionalString,
  UPLOAD_DIR: z.string().default('./uploads'),
  UPLOAD_PUBLIC_URL: optionalString,
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    // Logger depends on env, so print directly and exit.
    console.error(`[renza-api] Invalid environment variables:\n${lines.join('\n')}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
