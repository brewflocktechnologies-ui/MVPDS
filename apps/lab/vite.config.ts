import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { colorModeInitScript } from '@ds/engine/init-script';
import { platformCatalog, type PlatformCatalogPlugin } from '@ds/platform-client/vite';
import { builtInSystemIds } from './built-in-systems';

/**
 * Inlines the dependency-free colour-mode bootstrap into <head> so <html> carries
 * data-ds-system / data-ds-mode (and color-scheme) before first paint. Paired with
 * '@ds/tokens/css/all.css' this removes any flash of the wrong design system or mode.
 * The known ids (built-in systems plus the platform's tenants; only that tenant in a tenant-scoped run)
 * let a stale stored id fall back to the default.
 */
function colorModeInit(storageKey: string, catalog: PlatformCatalogPlugin): Plugin {
  return {
    name: 'ds-color-mode-init',
    async transformIndexHtml() {
      const loaded = await catalog.api.load();
      const tenantIds = loaded.systems.map((s) => s.id);
      const scoped = loaded.scope === 'tenant' && tenantIds.length > 0;
      const defaults = loaded.defaultSystem ? { system: loaded.defaultSystem, mode: 'system' } : undefined;
      const known = scoped ? tenantIds : [...builtInSystemIds(), ...tenantIds];
      return [{ tag: 'script', children: colorModeInitScript(storageKey, defaults, known), injectTo: 'head-prepend' }];
    },
  };
}

// The platform's tenant design systems (Studio), pulled in Node and exposed as virtual:ds-platform-catalog.
// The e2e labs set LAB_CATALOG_REUSE_MS=0, so a changed stand-in platform is read on the next refresh without waiting out the reuse window.
const reuseMs = process.env.LAB_CATALOG_REUSE_MS;
const platform = platformCatalog(reuseMs === undefined ? {} : { reuseMs: Number(reuseMs) });

export default defineConfig({
  plugins: [colorModeInit('mvpds', platform), platform, react(), tailwindcss()],
  // @ds/lit uses standard decorators on `accessor` fields. esbuild's default `esnext`
  // assumes native TC39 decorators, which no browser ships yet: lower them.
  esbuild: { target: 'es2022' },
  build: { target: 'es2022' },
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
