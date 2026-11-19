/**
 * Embed fixture: two origins from one command.
 *   http://localhost:5174   host pages (this Vite server, root `pages/`)
 *   http://localhost:5175   our origin: embed build + design-system CDN (cdn-server.ts)
 * `http://127.0.0.1:5174` serves the same pages under a different, foreign origin.
 *
 * `<page>-rtl.html` serves `<page>.html` with `dir="rtl"` on the page and the
 * loader (`data-dir`), so every page has an RTL variant without a copy.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { createCdnServer } from './cdn-server';

export const HOST_PORT = 5174;
export const CDN_PORT = 5175;
const pages = fileURLToPath(new URL('./pages/', import.meta.url));

function cdnOrigin(): Plugin {
  return {
    name: 'embed-fixture-cdn',
    configureServer(server) {
      const cdn = createCdnServer({ frameAncestors: [`http://localhost:${HOST_PORT}`] }).listen(CDN_PORT, '127.0.0.1');
      server.httpServer?.on('close', () => cdn.close());
    },
  };
}

function rtlVariants(): Plugin {
  return {
    name: 'embed-fixture-rtl',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = /^\/([a-z-]+)-rtl\.html$/.exec(req.url?.split('?')[0] ?? '');
        if (!match) return next();
        try {
          const source = await readFile(`${pages}${match[1]}.html`, 'utf8');
          const rtl = source.replace('<html lang="en" dir="ltr">', '<html lang="ar" dir="rtl">').replace('data-dir="ltr"', 'data-dir="rtl"');
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(await server.transformIndexHtml(req.url!, rtl));
        } catch {
          next();
        }
      });
    },
  };
}

/** Host pages must contain only what a real host page has: drop Vite's dev client (it defines custom elements). */
function withoutDevClient(): Plugin {
  return {
    name: 'embed-fixture-no-dev-client',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace(/<script type="module" src="\/@vite\/client"><\/script>\s*/, ''),
    },
  };
}

export default defineConfig({
  root: pages,
  plugins: [cdnOrigin(), rtlVariants(), withoutDevClient()],
  server: { host: '127.0.0.1', port: HOST_PORT, strictPort: true, hmr: false },
});
