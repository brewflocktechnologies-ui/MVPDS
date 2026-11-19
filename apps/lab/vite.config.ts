import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { colorModeInitScript } from '@ds/engine/init-script';
import { builtInSystemIds } from './built-in-systems';

/**
 * Inlines the dependency-free colour-mode bootstrap into <head> so <html> carries
 * data-ds-system / data-ds-mode (and color-scheme) before first paint. Paired with
 * '@ds/tokens/css/all.css' this removes any flash of the wrong design system or mode.
 * The built-in ids let a stale stored id fall back to the default.
 */
function colorModeInit(storageKey: string): Plugin {
  return {
    name: 'ds-color-mode-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: colorModeInitScript(storageKey, undefined, builtInSystemIds()), injectTo: 'head-prepend' }];
    },
  };
}

export default defineConfig({
  plugins: [colorModeInit('mvpds'), react(), tailwindcss()],
  // @ds/lit uses standard decorators on `accessor` fields. esbuild's default `esnext`
  // assumes native TC39 decorators, which no browser ships yet: lower them.
  esbuild: { target: 'es2022' },
  build: { target: 'es2022' },
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
