import type { StorybookConfig } from '@storybook/web-components-vite';

/**
 * The @ds/lit web-components Storybook (port 6007), composed into the React
 * Storybook (apps/storybook) through `refs`. Docs come from the Custom
 * Elements Manifest, so `cem analyze` runs before dev and build.
 */
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.ts'],
  addons: ['@storybook/addon-docs'],
  framework: {
    name: '@storybook/web-components-vite',
    options: {},
  },
  core: {
    disableTelemetry: true,
  },
  // Lit's standard (TC39) decorators: no browser ships them natively yet, so
  // lower them as the tests do (vitest.config.ts).
  async viteFinal(viteConfig) {
    return { ...viteConfig, esbuild: { ...viteConfig.esbuild, target: 'es2022' } };
  },
};

export default config;
