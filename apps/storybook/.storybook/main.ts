import type { StorybookConfig } from '@storybook/react-vite';

/**
 * The @ds/lit web-components Storybook, composed here. In dev it runs beside
 * this one (`pnpm storybook`); `pnpm storybook:build` writes it into this
 * build's `lit/` folder. Set DS_LIT_STORYBOOK_URL to compose another deployment.
 */
const litStorybookUrl = (dev: boolean) => process.env.DS_LIT_STORYBOOK_URL ?? (dev ? 'http://localhost:6007' : './lit');

/**
 * Storybook probes each ref once, at startup. A ref that didn't answer is then
 * fetched with credentials, which a Storybook dev server's CORS (`*`) refuses,
 * so in dev wait (bounded) for the Lit Storybook started alongside this one.
 */
async function waitForRef(url: string, timeoutMs = 60_000): Promise<void> {
  for (const deadline = Date.now() + timeoutMs; Date.now() < deadline; ) {
    try {
      if ((await fetch(`${url}/iframe.html`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  console.warn(`[storybook] ${url} did not answer: the @ds/lit ref loads after restarting this Storybook.`);
}

const config: StorybookConfig = {
  // Stories live next to the components they document.
  stories: ['../../../packages/react/src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  core: {
    disableTelemetry: true,
  },
  refs: async (_config, { configType }) => {
    const dev = configType === 'DEVELOPMENT';
    const url = litStorybookUrl(dev);
    if (dev) await waitForRef(url);
    return { lit: { title: 'Web components (@ds/lit)', url } };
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
