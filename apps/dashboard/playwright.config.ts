import { defineConfig, devices } from '@playwright/test';

/** Dedicated port: the suite never attaches to a dev server (`pnpm dashboard` uses 3000). */
export const E2E_PORT = 3100;
const baseURL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL,
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: {
    // Production server: the first-paint assertions are about what `next start` sends.
    command: `pnpm exec next build && pnpm exec next start -p ${E2E_PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
