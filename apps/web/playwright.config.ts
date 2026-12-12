import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end flow (SCANZAA.md Prompt 20): `npm run e2e -w @scanzaa/web` with the dev servers running (`npm run dev`).
 * Uses the installed Microsoft Edge by default (no browser download); set E2E_BROWSER_CHANNEL=chrome for Chrome.
 * Global setup creates throwaway test-domain accounts; teardown deletes them and everything they made.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  outputDir: './e2e/.results',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    ...devices['Desktop Edge'],
    channel: process.env.E2E_BROWSER_CHANNEL ?? 'msedge',
    baseURL: process.env.E2E_APP_URL ?? 'http://app.localhost:3000',
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    cwd: '../..',
    url: 'http://localhost:4000/api/v1/health',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
