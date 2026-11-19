import { defineConfig, devices } from '@playwright/test';

/**
 * AT-14 / AT-15 against the built embed (`pnpm --filter @ds/embed build`).
 * One Vite command serves both origins: host pages on 5174, our origin on 5175.
 * Hostile-page screenshots are compared with clean-page screenshots taken in
 * the same run, so baselines are written under test-results (not committed).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  snapshotPathTemplate: 'test-results/live-baselines/{arg}{ext}',
  use: {
    baseURL: 'http://localhost:5174',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: {
    command: 'pnpm exec vite',
    url: 'http://127.0.0.1:5174/clean.html',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
