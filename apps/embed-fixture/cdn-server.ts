/**
 * "Our origin" (default 5175): stands in for the platform. It serves
 *   /embed/   the embed build (`packages/embed/dist/embed`)
 *   /ds/      the design-system CDN (`packages/tokens/dist/ds`, then the
 *             fixture's own published systems in `generated/ds`)
 *   /fonts/   design-system web fonts (`generated/fonts`)
 *   /api/embed/token, /api/embed/session, /.well-known/embed-jwks.json
 *             the embed auth API (`@ds/embed-auth`)
 * with the production cache policy:
 *   /ds/<id>/<version>/*, /fonts/*   immutable (1 year; content-addressed or versioned)
 *   /ds/<id>/current.json  60 s, stale-while-revalidate (the pointer moves on publish / rollback)
 *   /embed/v1/assets/*     immutable (content-hashed)
 *   /embed/v1/loader.js    short TTL (stable URL)
 *   /embed/v1/panel.html   no-cache: its frame-ancestors depends on the query
 * Static files are public and CORS-enabled (the loader fetches JSON and
 * imports modules cross-origin; fonts load cross-origin); the API sets its own,
 * strict, CORS. The panel may only be framed by the allowed origins of the
 * tenant that owns the design system in its URL (`frame-ancestors`, `'none'`
 * for unknown systems), under a strict CSP: no inline scripts or styles,
 * nothing from other origins.
 *
 * Paths are served only in their one canonical spelling: plain characters, no
 * percent-encoding, no dot segments or empty segments, and the exact case of
 * the file on disk. The panel's CSP is chosen by the resolved file, so no
 * other spelling (`%70anel.html`, `Panel.html` on a case-insensitive disk) can
 * serve the panel without its headers.
 */
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { EMBED_API_PATHS, type EmbedAuthApi } from '@ds/embed-auth';

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.woff2': 'font/woff2',
};

const IMMUTABLE = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=300';
const POINTER = 'public, max-age=60, stale-while-revalidate=300';

function cachePolicy(path: string): string {
  if (/^\/ds\/[^/]+\/current\.json$/.test(path)) return POINTER;
  if (path.startsWith('/ds/') || path.startsWith('/fonts/') || path.startsWith('/embed/v1/assets/')) return IMMUTABLE;
  return SHORT;
}

/** Plain URL paths only: letters, digits, `.`, `_`, `-` and single slashes. Anything percent-encoded is refused. */
const CANONICAL_PATH = /^(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)+$/;

interface Root {
  prefix: string;
  /** The directory's real path (true case, no symlinks). */
  dir: string;
}

const realDir = (path: string): string => {
  try {
    return realpathSync.native(path);
  } catch {
    return path; // not built yet: nothing under it resolves
  }
};

/** The panel's policy: same-origin scripts, styles, images, fonts and connections only; framed only by `frameAncestors`. */
export function panelCsp(frameAncestors: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');
}

/**
 * Node request → Fetch `Request` (the API handlers are framework-neutral).
 * Acts as the trusted proxy: `X-Forwarded-For` is replaced with the socket's
 * address, so `forwardedForAddress()` reads an address the client can't pick.
 */
function toRequest(req: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) headers.append(name, item);
  }
  headers.set('x-forwarded-for', req.socket.remoteAddress ?? 'unknown');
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

export interface CdnServerOptions {
  api: EmbedAuthApi;
  origin: string;
  /** The fixture's own published systems and fonts (`ds/`, `fonts/`). */
  generatedRoot: string;
}

export function createCdnServer({ api, origin, generatedRoot }: CdnServerOptions): Server {
  const roots: Root[] = [
    { prefix: '/embed/', dir: realDir(fromHere('../../packages/embed/dist/embed')) },
    { prefix: '/ds/', dir: realDir(fromHere('../../packages/tokens/dist/ds')) },
    { prefix: '/ds/', dir: realDir(join(generatedRoot, 'ds')) },
    { prefix: '/fonts/', dir: realDir(join(generatedRoot, 'fonts')) },
  ];
  const panelFile = join(roots[0].dir, 'v1', 'panel.html');

  /** The file a canonical URL path names, exactly as it is on disk; undefined for anything else. */
  function resolveFile(path: string): string | undefined {
    if (!CANONICAL_PATH.test(path)) return undefined;
    for (const { prefix, dir } of roots.filter((r) => path.startsWith(r.prefix))) {
      const file = join(dir, ...path.slice(prefix.length).split('/'));
      try {
        // On a case-insensitive disk `Panel.html` exists too; only the exact spelling is served.
        if (statSync(file).isFile() && realpathSync.native(file) === file) return file;
      } catch {
        // not under this root; try the next
      }
    }
    return undefined;
  }

  function serveFile(req: IncomingMessage, res: ServerResponse, path: string, frameAncestors: () => Promise<string>): Promise<void> | void {
    const file = req.method === 'GET' || req.method === 'HEAD' ? resolveFile(path) : undefined;
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    const headers: Record<string, string> = {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': cachePolicy(path),
    };
    const respond = () => {
      res.writeHead(200, headers);
      if (req.method === 'HEAD') res.end();
      else createReadStream(file).pipe(res);
    };
    if (file !== panelFile) return respond();
    return frameAncestors().then((ancestors) => {
      headers['Content-Security-Policy'] = panelCsp(ancestors);
      headers['Cache-Control'] = 'no-cache';
      respond();
    });
  }

  const routes: Record<string, (req: IncomingMessage) => Promise<Response>> = {
    [EMBED_API_PATHS.token]: (req) => api.token(toRequest(req, origin)),
    [EMBED_API_PATHS.session]: (req) => api.session(toRequest(req, origin)),
    [EMBED_API_PATHS.jwks]: (req) => api.jwks(toRequest(req, origin)),
  };

  return createServer(async (req, res) => {
    // Route on the path exactly as sent: URL parsing would resolve `%2e%2e` and the like.
    const [path] = (req.url ?? '/').split('?');
    const query = new URL(req.url ?? '/', origin).searchParams;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const route = Object.hasOwn(routes, path) ? routes[path] : undefined;
      if (route) await send(res, await route(req));
      else await serveFile(req, res, path, () => api.panelFrameAncestors(query.get('system')));
    } catch {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal error');
    }
  });
}
