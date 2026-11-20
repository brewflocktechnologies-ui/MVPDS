import { defineConfig, devices } from '@playwright/test';
import { HOST_ORIGIN, HOST_PORT } from './ports';

/**
 * AT-14 / AT-15 against the built embed (`pnpm --filter @ds/embed build`), in
 * Chromium, Firefox and WebKit. One Vite command serves both origins: host
 * pages on 5174, our origin on 5175 (or EMBED_HOST_PORT / EMBED_CDN_PORT). Hostile-page screenshots are compared
 * with clean-page screenshots taken in the same run, so baselines are written
 * under test-results (not committed) and snapshots are never updated.
 */
const viewport = { width: 1280, height: 900 };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  snapshotPathTemplate: 'test-results/live-baselines/{arg}{ext}',
  updateSnapshots: 'none',
  // Generous for slow CI or a loaded machine; assertions wait for explicit signals, never for time.
  expect: { timeout: 10_000 },
  use: {
    baseURL: HOST_ORIGIN,
    viewport,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } },
  ],
  webServer: {
    command: 'pnpm exec vite --configLoader runner',
    url: `http://127.0.0.1:${HOST_PORT}/clean.html`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
