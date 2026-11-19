/**
 * "Our origin" (5175): serves the embed build (`packages/embed/dist/embed`) at
 * /embed/ and the design-system CDN (`packages/tokens/dist/ds`) at /ds/, with
 * the production cache policy:
 *   /ds/<id>/<version>/*   immutable (1 year)
 *   /ds/<id>/current.json  60 s, stale-while-revalidate (the pointer moves on publish / rollback)
 *   /embed/v1/assets/*     immutable (content-hashed)
 *   /embed/v1/loader.js, panel.html   short TTL (stable URLs)
 * Everything is public and CORS-enabled (the loader fetches JSON and imports
 * modules cross-origin). panel.html may only be framed by the allowed host
 * origins (`frame-ancestors`; per-tenant allow-lists come with Phase 3 auth),
 * under a strict CSP: no inline scripts or styles, nothing from other origins.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const ROOTS: Record<string, string> = {
  '/embed/': fromHere('../../packages/embed/dist/embed/'),
  '/ds/': fromHere('../../packages/tokens/dist/ds/'),
};

const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

const IMMUTABLE = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=300';
const POINTER = 'public, max-age=60, stale-while-revalidate=300';

function cachePolicy(path: string): string {
  if (/^\/ds\/[^/]+\/current\.json$/.test(path)) return POINTER;
  if (path.startsWith('/ds/') || path.startsWith('/embed/v1/assets/')) return IMMUTABLE;
  return SHORT;
}

/** Maps a URL path to a file under one of the roots; undefined for anything else (incl. traversal and dotfiles). */
function resolveFile(path: string): string | undefined {
  const prefix = Object.keys(ROOTS).find((p) => path.startsWith(p));
  if (!prefix || path.split('/').some((segment) => segment.startsWith('.'))) return undefined;
  const root = ROOTS[prefix];
  const file = normalize(join(root, decodeURIComponent(path.slice(prefix.length))));
  if (!file.startsWith(normalize(root).replace(/[\\/]?$/, sep))) return undefined;
  try {
    return statSync(file).isFile() ? file : undefined;
  } catch {
    return undefined;
  }
}

/** The panel's policy: same-origin scripts, styles, images and connections only. */
export function panelCsp(frameAncestors: string[]): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    `frame-ancestors ${frameAncestors.join(' ')}`,
  ].join('; ');
}

export function createCdnServer({ frameAncestors }: { frameAncestors: string[] }): Server {
  return createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://cdn.invalid').pathname;
    const file = req.method === 'GET' || req.method === 'HEAD' ? resolveFile(path) : undefined;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', cachePolicy(path));
    if (path.endsWith('/panel.html')) res.setHeader('Content-Security-Policy', panelCsp(frameAncestors));
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  });
}
