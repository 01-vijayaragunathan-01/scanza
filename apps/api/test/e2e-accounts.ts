/**
 * Accounts for the Playwright flow (apps/web/e2e), run by its global setup/teardown:
 *   create  → a throwaway Super Admin, chef and waiter in the test domain, each with a fresh random password,
 *             printed once as JSON on stdout (never written to disk);
 *   cleanup → deletes every test-domain user and what they created (restaurants, orders, activity).
 * Real accounts are never touched: everything is matched by the @test.scanzaa.local domain.
 */
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { prisma } from '../src/lib/prisma';
import { cleanupTestData, TEST_EMAIL_DOMAIN } from './helpers';

const password = () => `E2e-${randomBytes(12).toString('base64url')}-9a`;

async function account(label: string, platformRole: 'SUPER_ADMIN' | null) {
  const pass = password();
  const user = await prisma.user.create({
    data: {
      name: `E2E ${label}`,
      email: `e2e-${label}-${nanoid(8).toLowerCase()}${TEST_EMAIL_DOMAIN}`,
      passwordHash: await bcrypt.hash(pass, 10),
      platformRole,
    },
  });
  return { name: user.name, email: user.email, password: pass };
}

async function main(mode: string | undefined) {
  if (mode === 'create') {
    const accounts = {
      admin: await account('admin', 'SUPER_ADMIN'),
      chef: await account('chef', null),
      waiter: await account('waiter', null),
    };
    process.stdout.write(JSON.stringify(accounts));
  } else if (mode === 'cleanup') {
    await cleanupTestData();
  } else {
    throw new Error('Usage: e2e-accounts.ts create|cleanup');
  }
}

main(process.argv[2])
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
