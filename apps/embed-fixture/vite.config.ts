/**
 * Embed fixture: two origins from one command (ports from `./ports`).
 *   http://localhost:5174   host pages (this Vite server, root `pages/`) and
 *                           the host's backend (`host-backend.ts`)
 *   http://localhost:5175   our origin: embed build, design-system CDN and
 *                           embed auth API (cdn-server.ts)
 * `http://127.0.0.1:5174` serves the same pages under a different, foreign origin.
 *
 * `<page>-rtl.html` serves `<page>.html` with `dir="rtl"` on the page and the
 * loader (`data-dir`), so every page has an RTL variant without a copy.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { EMBED_API_PATHS } from '@ds/embed-auth';
import { defineConfig, type Plugin } from 'vite';
import { createCdnServer } from './cdn-server';
import { hostTokenEndpoint } from './host-backend';
import { createFixturePlatform } from './platform';
import { CDN_ORIGIN, CDN_PORT, HOST_ORIGIN, HOST_PORT, PAGES_CDN_ORIGIN } from './ports';

const pages = fileURLToPath(new URL('./pages/', import.meta.url));

function cdnOrigin(): Plugin {
  return {
    name: 'embed-fixture-cdn',
    async configureServer(server) {
      const cdn = createCdnServer({ api: await createFixturePlatform(), origin: CDN_ORIGIN }).listen(CDN_PORT, '127.0.0.1');
      server.httpServer?.on('close', () => cdn.close());
    },
  };
}

function hostBackend(): Plugin {
  return {
    name: 'embed-fixture-host-backend',
    configureServer(server) {
      // Server to server: straight to our origin's loopback address.
      server.middlewares.use(hostTokenEndpoint({ tokenEndpoint: `http://127.0.0.1:${CDN_PORT}${EMBED_API_PATHS.token}`, hostOrigin: HOST_ORIGIN }));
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

/** Pages name our origin literally (`http://localhost:5175`); point them at the configured port. */
function cdnOriginInPages(): Plugin {
  return {
    name: 'embed-fixture-cdn-origin',
    transformIndexHtml: (html) => html.replaceAll(PAGES_CDN_ORIGIN, CDN_ORIGIN),
  };
}

export default defineConfig({
  root: pages,
  plugins: [cdnOrigin(), hostBackend(), rtlVariants(), withoutDevClient(), cdnOriginInPages()],
  server: {
    host: '127.0.0.1',
    port: HOST_PORT,
    strictPort: true,
    hmr: false,
    // Serve the pages only: the fixture's secrets and keys sit next to them (outside `pages/`).
    fs: { strict: true, allow: [pages] },
  },
});
