import { PrismaClient } from '@prisma/client';
import { env, isProd, isTest } from '../config/env';
import { onShutdown } from './shutdown';

/**
 * Singleton PrismaClient. In dev, reuse across tsx watch reloads to avoid exhausting
 * Neon pooled connections. Schema + `prisma generate` arrive in Prompt 3.
 * PrismaClient connects lazily, so the API boots without DATABASE_URL until a query runs.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: isProd ? ['error'] : ['warn', 'error'],
    // Prisma's 5 s default is too tight when the DB region is far away (each round trip ~1 s from India
    // to us-east-1). Keep transactions short anyway; this only stops slow-but-valid ones from failing.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });

if (!isProd) globalForPrisma.prisma = prisma;

/**
 * Keep-alive (DB_KEEPALIVE_SECONDS, default 240 s in development): Neon suspends an idle compute after ~5 min and
 * drops its connections, so the next request paid a 1–2 s wake-up ("Error in PostgreSQL connection: Closed").
 */
const keepAliveSeconds = env.DB_KEEPALIVE_SECONDS ?? (env.NODE_ENV === 'development' ? 240 : 0);
let keepAlive: ReturnType<typeof setInterval> | undefined;
if (keepAliveSeconds > 0 && !isTest) {
  keepAlive = setInterval(() => void warmPool(), keepAliveSeconds * 1000);
  keepAlive.unref();
}

/** Pool size Prisma uses: `connection_limit` in DATABASE_URL (Prisma's own default otherwise; we assume 5). */
function poolSize(): number {
  try {
    const n = Number(new URL(process.env.DATABASE_URL ?? '').searchParams.get('connection_limit'));
    return Number.isInteger(n) && n > 0 ? Math.min(n, 20) : 5;
  } catch {
    return 5;
  }
}

/**
 * Opens (or keeps open) every pooled connection at once. Prisma connects lazily, and each new TLS connection to
 * a far-away Neon region costs ~1 s, so the first requests that ran queries in parallel (login, the overview,
 * any page right after a restart) paid it several times. Called on boot (server.ts) and by the keep-alive.
 * Never throws: a failed ping just reconnects on the next query.
 */
export async function warmPool(): Promise<void> {
  await Promise.all(
    Array.from({ length: poolSize() }, () => prisma.$queryRaw`SELECT 1`.catch(() => undefined)),
  );
}

onShutdown('prisma', () => {
  if (keepAlive) clearInterval(keepAlive);
  return prisma.$disconnect();
});
