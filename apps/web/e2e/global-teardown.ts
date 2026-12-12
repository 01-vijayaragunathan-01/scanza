import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/** Deletes every test-domain account and what it created (restaurant, menu, tables, orders, activity). */
export default function globalTeardown() {
  execFileSync('npx', ['tsx', '--env-file=.env', 'test/e2e-accounts.ts', 'cleanup'], {
    cwd: resolve(__dirname, '../../api'),
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });
}
