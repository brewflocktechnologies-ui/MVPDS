/**
 * "Our origin" (default 5175): stands in for the platform. It serves
 *   /embed/   the embed build (`packages/embed/dist/embed`)
 *   /ds/      the design-system CDN (`packages/tokens/dist/ds`)
 *   /api/embed/token, /api/embed/session, /.well-known/embed-jwks.json
 *             the embed auth API (`@ds/embed-auth`)
 * with the production cache policy:
 *   /ds/<id>/<version>/*   immutable (1 year)
 *   /ds/<id>/current.json  60 s, stale-while-revalidate (the pointer moves on publish / rollback)
 *   /embed/v1/assets/*     immutable (content-hashed)
 *   /embed/v1/loader.js, panel.html   short TTL (stable URLs)
 * Static files are public and CORS-enabled (the loader fetches JSON and
 * imports modules cross-origin); the API sets its own, strict, CORS. The panel
 * may only be framed by the allowed origins of the tenant that owns the design
 * system in its URL (`frame-ancestors`, `'none'` for unknown systems), under
 * a strict CSP: no inline scripts or styles, nothing from other origins.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { EMBED_API_PATHS, type EmbedAuthApi } from '@ds/embed-auth';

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

/** The panel's policy: same-origin scripts, styles, images and connections only; framed only by `frameAncestors`. */
export function panelCsp(frameAncestors: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');
}

/** Node request → Fetch `Request` (the API handlers are framework-neutral). */
function toRequest(req: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) headers.append(name, item);
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(new URL(req.url ?? '/', origin), {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream<Uint8Array>) : undefined,
    duplex: 'half',
  } as RequestInit);
}

async function send(res: ServerResponse, response: Response): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

function serveFile(req: IncomingMessage, res: ServerResponse, path: string, csp?: string): void {
  const file = req.method === 'GET' || req.method === 'HEAD' ? resolveFile(path) : undefined;
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  res.setHeader('Cache-Control', cachePolicy(path));
  if (csp) res.setHeader('Content-Security-Policy', csp);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(file).pipe(res);
}

export function createCdnServer({ api, origin }: { api: EmbedAuthApi; origin: string }): Server {
  const routes: Record<string, (req: IncomingMessage) => Promise<Response>> = {
    [EMBED_API_PATHS.token]: (req) => api.token(toRequest(req, origin), { address: req.socket.remoteAddress ?? 'unknown' }),
    [EMBED_API_PATHS.session]: (req) => api.session(toRequest(req, origin)),
    [EMBED_API_PATHS.jwks]: (req) => api.jwks(toRequest(req, origin)),
  };

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', origin);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const route = Object.hasOwn(routes, url.pathname) ? routes[url.pathname] : undefined;
      if (route) await send(res, await route(req));
      else if (url.pathname.endsWith('/panel.html')) serveFile(req, res, url.pathname, panelCsp(await api.panelFrameAncestors(url.searchParams.get('system'))));
      else serveFile(req, res, url.pathname);
    } catch {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal error');
    }
  });
}
