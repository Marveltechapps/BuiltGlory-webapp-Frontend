import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const web = process.env.E2E_WEB_URL || 'http://localhost:3000';
const dashboard = process.env.E2E_DASHBOARD_URL || 'http://localhost:5173';
// Cross-app flows run against the isolated stack (BG-Service/scripts/e2e-stack.mjs): API :5101, web :3100, dashboard :5184.
const FLOWS_API = 'http://127.0.0.1:5101';
const flowsWeb = process.env.E2E_FLOWS_WEB_URL || 'http://localhost:3100';
const flowsDashboard = process.env.E2E_FLOWS_DASHBOARD_URL || 'http://localhost:5184';
const port = (url: string) => new URL(url).port;

// The stack, web and dashboard servers start only for the projects that use them, so `--project=web` keeps
// targeting a developer's own :3000 / :5173 servers.
const STACK_PROJECTS = /^(flows|qa)$/;
const argv = process.argv;
const runsStack =
  process.env.E2E_FLOWS === '1' ||
  argv.some((arg, i) => STACK_PROJECTS.test(arg.replace(/^--project=/, '')) && (arg.startsWith('--project=') || argv[i - 1] === '--project'));
const reuse = process.env.E2E_REUSE_SERVER === '1';
const service = path.resolve(__dirname, '../BG-Service');
const dashboardApp = path.resolve(__dirname, '../BG-Dashboard-Frontend');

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
    {
      name: 'qa',
      testMatch: /qa-[^\\/]*\.web\.spec\.ts$/,
      timeout: 180_000,
      expect: { timeout: 20_000 },
      use: { baseURL: flowsWeb, actionTimeout: 20_000, navigationTimeout: 60_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
    },
  ],
  webServer: runsStack
    ? [
        {
          command: 'node scripts/e2e-stack.mjs',
          cwd: service,
          wait: { stdout: /\[e2e-stack\] ready/ },
          timeout: 240_000,
          stdout: 'pipe',
          env: {
            E2E_STACK_DIR: '.e2e',
            E2E_API_PORT: port(FLOWS_API),
            E2E_MONGO_PORT: '27018',
            E2E_REDIS_DB: '14',
            E2E_WEB_URL: flowsWeb,
            E2E_DASHBOARD_URL: flowsDashboard,
            E2E_REUSE: reuse ? '1' : '0',
          },
        },
        {
          command: `npx next dev --port ${port(flowsWeb)}`,
          url: flowsWeb,
          reuseExistingServer: reuse,
          timeout: 300_000,
          env: { NEXT_PUBLIC_API_BASE_URL: `${FLOWS_API}/api/v1`, NEXT_DIST_DIR: '.next-e2e' },
        },
        {
          command: `npx vite --host 127.0.0.1 --port ${port(flowsDashboard)} --strictPort`,
          cwd: dashboardApp,
          url: flowsDashboard.replace('localhost', '127.0.0.1'),
          reuseExistingServer: reuse,
          timeout: 180_000,
          env: { VITE_API_URL: FLOWS_API, VITE_SOCKET_URL: FLOWS_API },
        },
      ]
    : undefined,
});
