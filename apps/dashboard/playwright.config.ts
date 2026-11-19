import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Dedicated port: the suite never attaches to a dev server (`pnpm dashboard` uses 3000). */
export const E2E_PORT = 3100;
const baseURL = `http://localhost:${E2E_PORT}`;

/**
 * The server's writable store: a fresh copy of the built-in systems (`pnpm tokens`
 * output) per run, so the Studio tests never mutate packages/tokens/dist. The Studio
 * repository is created beside it (`studio/`).
 */
export const E2E_STORE_ROOT = join(tmpdir(), 'mvpds-dashboard-e2e', 'ds');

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
    command: `node scripts/seed-store.mjs "${E2E_STORE_ROOT}" --clean && pnpm run build && pnpm exec next start -p ${E2E_PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { STUDIO_ENABLED: '1', DS_STORE_ROOT: E2E_STORE_ROOT },
  },
});
