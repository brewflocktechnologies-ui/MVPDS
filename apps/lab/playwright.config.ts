import { defineConfig, devices } from '@playwright/test';
import { CATALOG_TOKEN, LAB_PLATFORM_PORT, LAB_PLATFORM_URL, LAB_TENANT_PORT, LAB_TENANT_URL, STUB_PORT, STUB_URL } from './e2e/platform-env';

/**
 * The plain lab's port. Default 5173, the dev lab (`pnpm dev`, reused when running); set LAB_E2E_PORT to run
 * the suite on a lab of its own while `pnpm platform` holds 5173.
 */
const PLAIN_PORT = Number(process.env.LAB_E2E_PORT ?? 5173);
const PLAIN_URL = `http://localhost:${PLAIN_PORT}`;

/** A lab dev server, started on its own port with its own platform settings. */
const lab = (port: number, url: string, env: Record<string, string>) => ({
  command: `pnpm exec vite --port ${port} --strictPort`,
  url,
  reuseExistingServer: false,
  timeout: 120_000,
  env,
});

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: PLAIN_URL,
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: [
    {
      // The plain lab: no platform (an empty token turns the catalogue off, whatever the shell has set).
      command: `pnpm exec vite --port ${PLAIN_PORT} --strictPort`,
      url: PLAIN_URL,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { DS_CATALOG_TOKEN: '' },
    },
    // platform-tenants.spec.ts: a stand-in platform, and two labs reading it.
    {
      command: 'node e2e/stub-platform.mjs',
      url: `${STUB_URL}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: { STUB_PLATFORM_PORT: String(STUB_PORT), DS_CATALOG_TOKEN: CATALOG_TOKEN },
    },
    lab(LAB_PLATFORM_PORT, LAB_PLATFORM_URL, { DS_PLATFORM_URL: STUB_URL, DS_CATALOG_TOKEN: CATALOG_TOKEN, DS_SCOPE: 'all', LAB_CATALOG_REUSE_MS: '0' }),
    lab(LAB_TENANT_PORT, LAB_TENANT_URL, { DS_PLATFORM_URL: STUB_URL, DS_CATALOG_TOKEN: CATALOG_TOKEN, DS_SCOPE: 'tenant', DS_TENANT: 'github', LAB_CATALOG_REUSE_MS: '0' }),
  ],
});
