import { defineConfig } from 'vitest/config';

/**
 * Two projects: fast jsdom unit tests, and real-browser tests (Vitest browser mode,
 * Playwright Chromium) for behaviour jsdom cannot model: the cascade across shadow
 * roots, adopted stylesheets and computed custom properties.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: { name: 'unit', environment: 'jsdom', include: ['test/**/*.test.{ts,tsx}'], exclude: ['test/**/*.browser.test.ts'] },
      },
      {
        test: {
          name: 'browser',
          include: ['test/**/*.browser.test.ts'],
          browser: { enabled: true, provider: 'playwright', headless: true, instances: [{ browser: 'chromium' }] },
        },
      },
    ],
  },
});
