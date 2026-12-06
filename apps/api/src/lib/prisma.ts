import { PrismaClient } from '@prisma/client';
import { isProd } from '../config/env';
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

onShutdown('prisma', () => prisma.$disconnect());
