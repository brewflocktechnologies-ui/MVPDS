/**
 * The embed auth HTTP API on our origin, as Fetch API handlers
 * (`Request` → `Response`), so a Next route handler can mount them as they are
 * and a Node server through a small adapter.
 *
 *   POST /api/embed/token            tenant backend → JWT (server to server)
 *        Authorization: Bearer <tenant secret>
 *        { "tenant": "acme", "sub": "user-1", "origin": "https://shop.acme.com", "name"?: "Ada" }
 *        → 200 { "token", "exp" } | 400 | 401 | 403 origin_not_allowed | 413 | 415 | 429
 *   GET  /.well-known/embed-jwks.json  public keys, cacheable, CORS `*` (no credentials)
 *   POST /api/embed/session          panel (our origin only) → minimal session
 *        Authorization: Bearer <JWT>
 *        { "origin": "<the panel's bound parent origin>", "system": "acme--fluent2" }
 *        → 200 { "tenant", "sub", "name"?, "exp" } | 401 | 403
 *
 * CORS: the token and session endpoints send no CORS headers at all, so no
 * other origin can read them from a browser (and the `Authorization` header
 * fails preflight). The session endpoint also rejects any request whose
 * `Origin` isn't the panel's origin. Responses carrying tokens are `no-store`.
 * Errors name a code only; details go to `log`, which never sees a token or
 * secret.
 */
import { isValidOrigin } from '@ds/embed/origin';
import { assertValidSystemId } from '@ds/tokens';
import { embedJwks, type EmbedKeySet } from './keys';
import type { RateLimiter } from './rate-limit';
import { matchTenantSecret } from './secrets';
import { frameAncestorsFor, type EmbedTenantRegistry } from './tenants';
import { EmbedAuthError, mintEmbedToken, verifyEmbedToken } from './token';

export const EMBED_API_PATHS = {
  token: '/api/embed/token',
  session: '/api/embed/session',
  jwks: '/.well-known/embed-jwks.json',
} as const;

/** Request bodies are tiny JSON objects. */
export const MAX_BODY_BYTES = 4096;
export const JWKS_MAX_AGE_SECONDS = 300;

export interface EmbedSession {
  tenant: string;
  sub: string;
  name?: string;
  exp: number;
}

export interface EmbedAuthApiOptions {
  registry: EmbedTenantRegistry;
  /** `iss` of every token, e.g. `https://platform.example`. */
  issuer: string;
  keys: EmbedKeySet;
  /** The origin that serves the panel: the only caller of the session endpoint. */
  panelOrigin: string;
  /** Limits the token endpoint per client address. */
  limiter: RateLimiter;
  /** Seconds since the epoch; tests only. */
  now?: () => number;
  /** Rejection log. Receives codes and ids, never tokens or secrets. */
  log?: (event: string, detail: Record<string, string>) => void;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(code);
  }
}

const BEARER = /^Bearer ([\x21-\x7e]{1,8192})$/;

function isValidSystemId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    assertValidSystemId(value);
    return true;
  } catch {
    return false;
  }
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

function bearer(request: Request, challenge: string): string {
  const match = BEARER.exec(request.headers.get('authorization') ?? '');
  if (!match) throw new HttpError(401, 'unauthorized', { 'WWW-Authenticate': challenge });
  return match[1];
}

function allowMethod(request: Request, method: string): void {
  if (request.method !== method) throw new HttpError(405, 'method_not_allowed', { Allow: method });
}

/** Reads a JSON object body of at most `MAX_BODY_BYTES`, without buffering more than that. */
async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) throw new HttpError(415, 'unsupported_media_type');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large');
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) throw new HttpError(413, 'payload_too_large');
      chunks.push(chunk);
    }
  }
  let value: unknown;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_request');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new HttpError(400, 'invalid_request');
  return value as Record<string, unknown>;
}

export function createEmbedAuthApi({ registry, issuer, keys, panelOrigin, limiter, now, log = () => {} }: EmbedAuthApiOptions) {
  if (!isValidOrigin(panelOrigin)) throw new Error(`[embed-auth] invalid panel origin "${panelOrigin}"`);
  const signer = { issuer, keys, now };
  const verifier = { issuer, publicKeys: keys.publicKeys, now };

  const handle =
    <A extends unknown[]>(endpoint: string, run: (request: Request, ...args: A) => Promise<Response>) =>
    async (request: Request, ...args: A): Promise<Response> => {
      try {
        return await run(request, ...args);
      } catch (error) {
        if (error instanceof HttpError) {
          log(`${endpoint}.rejected`, { status: String(error.status), code: error.code });
          return json(error.status, { error: error.code }, error.headers);
        }
        throw error;
      }
    };

  return {
    /** Tenant backend → token. `client.address` keys the rate limit. */
    token: handle('token', async (request: Request, client: { address: string }) => {
      allowMethod(request, 'POST');
      if (!limiter.take(client.address)) throw new HttpError(429, 'rate_limited', { 'Retry-After': '1' });
      const secret = bearer(request, 'Bearer realm="embed-token"');
      const body = await readJsonObject(request);
      const tenant = typeof body.tenant === 'string' ? await registry.byId(body.tenant) : undefined;
      const key = tenant && matchTenantSecret(tenant, secret);
      if (!tenant || !key) throw new HttpError(401, 'invalid_client', { 'WWW-Authenticate': 'Bearer realm="embed-token", error="invalid_token"' });
      try {
        const { token, exp } = await mintEmbedToken(tenant, { sub: body.sub as string, origin: body.origin as string, name: body.name as string | undefined }, signer);
        log('token.minted', { tenant: tenant.tenantId, key: key.id });
        return json(200, { token, exp });
      } catch (error) {
        if (!(error instanceof EmbedAuthError)) throw error;
        log('token.refused', { tenant: tenant.tenantId, code: error.code, reason: error.message });
        throw new HttpError(error.code === 'origin_not_allowed' ? 403 : 400, error.code);
      }
    }),

    /** Panel → session. Same-origin only. */
    session: handle('session', async (request: Request) => {
      allowMethod(request, 'POST');
      if (request.headers.get('origin') !== panelOrigin) throw new HttpError(403, 'forbidden');
      const challenge = 'Bearer realm="embed-session", error="invalid_token"';
      const token = bearer(request, challenge);
      const { origin, system } = await readJsonObject(request);
      if (!isValidOrigin(origin) || !isValidSystemId(system)) throw new HttpError(400, 'invalid_request');
      const tenant = await registry.bySystem(system);
      if (!tenant) throw new HttpError(401, 'invalid_token', { 'WWW-Authenticate': challenge });
      try {
        const claims = await verifyEmbedToken(token, { expectedOrigin: origin, tenant }, verifier);
        const session: EmbedSession = { tenant: claims.tenant, sub: claims.sub, ...(claims.name === undefined ? {} : { name: claims.name }), exp: claims.exp };
        return json(200, session);
      } catch (error) {
        if (!(error instanceof EmbedAuthError)) throw error;
        log('session.refused', { tenant: tenant.tenantId, reason: error.message });
        throw new HttpError(401, 'invalid_token', { 'WWW-Authenticate': challenge });
      }
    }),

    /** Public keys. Cacheable; readable from any origin (no credentials). */
    jwks: handle('jwks', async (request: Request) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed', { Allow: 'GET, HEAD' });
      return json(200, embedJwks(keys), { 'Cache-Control': `public, max-age=${JWKS_MAX_AGE_SECONDS}`, 'Access-Control-Allow-Origin': '*' });
    }),

    /** The panel's `frame-ancestors` for the system in its URL; `'none'` for an invalid or unknown one. */
    async panelFrameAncestors(system: string | null): Promise<string> {
      return frameAncestorsFor(isValidSystemId(system) ? await registry.bySystem(system) : undefined);
    },
  };
}

export type EmbedAuthApi = ReturnType<typeof createEmbedAuthApi>;
