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
  });

if (!isProd) globalForPrisma.prisma = prisma;

onShutdown('prisma', () => prisma.$disconnect());
