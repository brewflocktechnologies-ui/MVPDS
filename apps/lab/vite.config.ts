import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { colorModeInitScript } from '@ds/engine/init-script';

/**
 * Inlines the dependency-free colour-mode bootstrap into <head> so <html> carries
 * data-ds-system / data-ds-mode (and color-scheme) before first paint. Paired with
 * '@ds/tokens/css/all.css' this removes any flash of the wrong design system or mode.
 */
function colorModeInit(storageKey: string): Plugin {
  return {
    name: 'ds-color-mode-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: colorModeInitScript(storageKey, undefined, builtInSystemIds()), injectTo: 'head-prepend' }];
    },
  };
}

/** Ids of the built-in design systems, so a stale stored id falls back to the default. */
function builtInSystemIds(): string[] {
  const catalog = createRequire(import.meta.url).resolve('@ds/tokens/systems.json');
  return (JSON.parse(readFileSync(catalog, 'utf8')) as { systems: { manifest: { id: string } }[] }).systems.map(
    (s) => s.manifest.id,
  );
}

export default defineConfig({
  plugins: [colorModeInit('mvpds'), react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
