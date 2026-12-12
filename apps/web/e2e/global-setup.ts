import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/** Creates the throwaway accounts (see apps/api/test/e2e-accounts.ts) and hands them to the tests via env. */
export default function globalSetup() {
  const out = execFileSync('npx', ['tsx', '--env-file=.env', 'test/e2e-accounts.ts', 'create'], {
    cwd: resolve(__dirname, '../../api'),
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  process.env.E2E_ACCOUNTS = out.trim();
}
