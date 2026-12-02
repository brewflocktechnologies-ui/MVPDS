import type { StorybookConfig } from '@storybook/react-vite';

/**
 * The React (shadcn on Base UI) Storybook, port 6006. It stands alone: the
 * @ds/lit web-components Storybook (packages/lit, port 6007) is a separate
 * Storybook with its own build.
 */
const config: StorybookConfig = {
  // Stories live next to the components they document.
  stories: ['../../../packages/react/src/**/*.stories.@(ts|tsx)'],
  // addon-a11y: axe-core checks on every story, in the selected Tenant, Theme and Mode (see `a11y` in preview).
  // Chromatic: the Visual tests panel (screenshot comparisons; runs only after signing in to a Chromatic project).
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@chromatic-com/storybook'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  core: {
    disableTelemetry: true,
  },
  // @ds/react styles are Tailwind 4: compile them with the Vite plugin. The platform's tenant design systems
  // (Studio) come in as `virtual:ds-platform-catalog`, loaded here in Node and refreshed on every page load,
  // so a tenant published since shows after a browser refresh (see docs/integration/platform-catalog.md).
  async viteFinal(viteConfig) {
    const { default: tailwindcss } = await import('@tailwindcss/vite');
    const { platformCatalog } = await import('@ds/platform-client/vite');
    return { ...viteConfig, plugins: [...(viteConfig.plugins ?? []), tailwindcss(), platformCatalog()] };
  },
};

export default config;
