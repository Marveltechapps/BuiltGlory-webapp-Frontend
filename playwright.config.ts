import { defineConfig, devices } from '@playwright/test';

const web = process.env.E2E_WEB_URL || 'http://localhost:3000';
const dashboard = process.env.E2E_DASHBOARD_URL || 'http://localhost:5173';
// Cross-app flows run against the isolated stack (BG-Service/scripts/e2e-stack.mjs) and its web build on :3100.
const flowsWeb = process.env.E2E_FLOWS_WEB_URL || 'http://localhost:3100';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  use: { ...devices['Desktop Chrome'], channel: 'chrome', trace: 'off' },
  projects: [
    { name: 'web', testMatch: /(^|[\\/])web\.spec\.ts$/, use: { baseURL: web } },
    { name: 'dashboard', testMatch: /(^|[\\/])dashboard\.spec\.ts$/, use: { baseURL: dashboard } },
    {
      name: 'flows',
      testMatch: /flows[\\/].*\.spec\.ts$/,
      timeout: 180_000,
      expect: { timeout: 20_000 },
      use: { baseURL: flowsWeb, actionTimeout: 20_000, navigationTimeout: 60_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
    },
  ],
});
