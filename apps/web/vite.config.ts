import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { colorModeInitScript } from '@ds/engine/init-script';

/**
 * Inlines the dependency-free colour-mode bootstrap into <head> so <html> carries
 * data-ds-theme / data-ds-tenant / data-ds-mode (and color-scheme) before first paint.
 * Paired with '@ds/tokens/css/all.css' this removes any flash of the wrong mode.
 */
function colorModeInit(storageKey: string): Plugin {
  return {
    name: 'ds-color-mode-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: colorModeInitScript(storageKey), injectTo: 'head-prepend' }];
    },
  };
}

export default defineConfig({
  plugins: [colorModeInit('mvpds'), react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
