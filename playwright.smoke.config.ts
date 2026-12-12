import {defineConfig, devices} from '@playwright/test';

const target = new URL(process.env.SMOKE_BASE_URL || 'https://luch-ans.github.io/trip-together/');
if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash) {
  throw new Error('SMOKE_BASE_URL must be an HTTPS application URL without credentials, query or hash.');
}
if (!target.pathname.endsWith('/')) target.pathname += '/';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.smoke.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: {timeout: 15_000},
  outputDir: 'test-results/smoke',
  // Only named user steps and fixed, credential-free explanations are retained.
  reporter: [['./e2e/safe-reporter.ts']],
  use: {
    ...devices['Desktop Chrome'],
    browserName: 'chromium',
    channel: 'chromium',
    baseURL: target.href,
    viewport: {width: 1440, height: 1000},
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
