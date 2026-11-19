import { decodeJwt } from 'jose';
import { describe, expect, it } from 'vitest';
import { createEmbedAuthApi, InMemoryEmbedTenantRegistry, MAX_BODY_BYTES, TokenBucketLimiter, type RateLimiter } from '../src';
import { ACME_SECRET, acme, globex, HOST, ISSUER, keySet, OTHER_ALLOWED } from './fixtures';

const PANEL = 'https://embed.platform.test';
const client = { address: '203.0.113.7' };
const unlimited: RateLimiter = { take: () => true };

async function setup({ limiter = unlimited }: { limiter?: RateLimiter } = {}) {
  const { keys } = await keySet('k1');
  const logged: string[] = [];
  const api = createEmbedAuthApi({
    registry: new InMemoryEmbedTenantRegistry([acme, globex]),
    issuer: ISSUER,
    keys,
    panelOrigin: PANEL,
    limiter,
    log: (event, detail) => logged.push(`${event} ${JSON.stringify(detail)}`),
  });
  return { api, keys, logged };
}

const tokenRequest = (body: unknown, { secret = ACME_SECRET, contentType = 'application/json', method = 'POST' } = {}) =>
  new Request(`${PANEL}/api/embed/token`, {
    method,
    headers: { 'content-type': contentType, ...(secret ? { authorization: `Bearer ${secret}` } : {}) },
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

const sessionRequest = (token: string | undefined, body: unknown, { origin = PANEL }: { origin?: string | null } = {}) =>
  new Request(`${PANEL}/api/embed/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const validMint = { tenant: 'acme', sub: 'user-1', origin: HOST, name: 'Ada' };

describe('POST /api/embed/token', () => {
  it('mints a token for an authenticated tenant, uncacheable and without CORS', async () => {
    const { api, logged } = await setup();
    const response = await api.token(tokenRequest(validMint), client);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const { token, exp } = (await response.json()) as { token: string; exp: number };
    expect(decodeJwt(token)).toMatchObject({ tenant: 'acme', sub: 'user-1', origin: HOST, name: 'Ada', exp });
    expect(logged.join('\n')).not.toContain(token);
    expect(logged.join('\n')).not.toContain(ACME_SECRET);
  });

  it.each([
    ['no secret', validMint, { secret: '' }, 401, 'unauthorized'],
    ['a wrong secret', validMint, { secret: 'wrong' }, 401, 'invalid_client'],
    ["another tenant's secret", { ...validMint, tenant: 'globex' }, {}, 401, 'invalid_client'],
    ['an unknown tenant', { ...validMint, tenant: 'initech' }, {}, 401, 'invalid_client'],
    ['an origin that is not allow-listed', { ...validMint, origin: 'https://evil.test' }, {}, 403, 'origin_not_allowed'],
    ['a missing sub', { tenant: 'acme', origin: HOST }, {}, 400, 'invalid_request'],
    ['invalid JSON', '{"tenant":', {}, 400, 'invalid_request'],
    ['a JSON array', [validMint], {}, 400, 'invalid_request'],
    ['a form body', validMint, { contentType: 'application/x-www-form-urlencoded' }, 415, 'unsupported_media_type'],
    ['GET', validMint, { method: 'GET' }, 405, 'method_not_allowed'],
  ] as const)('refuses %s', async (_case, body, options, status, error) => {
    const { api, logged } = await setup();
    const response = await api.token(tokenRequest(body, options), client);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
    expect(logged.join('\n')).not.toContain(ACME_SECRET);
  });

  it('refuses an oversized body without reading all of it', async () => {
    const { api } = await setup();
    const response = await api.token(tokenRequest({ ...validMint, sub: 'x'.repeat(MAX_BODY_BYTES) }), client);
    expect(response.status).toBe(413);
  });

  it('rate-limits per client address before authenticating', async () => {
    const { api } = await setup({ limiter: new TokenBucketLimiter({ capacity: 2, refillPerSecond: 0.001 }) });
    expect((await api.token(tokenRequest(validMint, { secret: 'wrong' }), client)).status).toBe(401);
    expect((await api.token(tokenRequest(validMint), client)).status).toBe(200);
    const limited = await api.token(tokenRequest(validMint), client);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('1');
    expect((await api.token(tokenRequest(validMint), { address: '198.51.100.1' })).status).toBe(200);
  });
});

describe('POST /api/embed/session', () => {
  async function minted(api: Awaited<ReturnType<typeof setup>>['api'], body = validMint) {
    return ((await (await api.token(tokenRequest(body), client)).json()) as { token: string }).token;
  }

  it('returns a minimal session for a valid token on its bound origin', async () => {
    const { api } = await setup();
    const token = await minted(api);
    const response = await api.session(sessionRequest(token, { origin: HOST, system: 'acme--fluent2' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(await response.json()).toEqual({ tenant: 'acme', sub: 'user-1', name: 'Ada', exp: decodeJwt(token).exp });
  });

  it.each([
    ['another allowed origin than the token is bound to', { origin: OTHER_ALLOWED, system: 'acme--fluent2' }],
    ['a non-allow-listed origin', { origin: 'https://evil.test', system: 'acme--fluent2' }],
    ["another tenant's design system", { origin: HOST, system: 'globex--material3' }],
    ['an unknown design system', { origin: HOST, system: 'initech--fluent2' }],
  ])('401 for %s', async (_case, body) => {
    const { api } = await setup();
    const response = await api.session(sessionRequest(await minted(api), body));
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toMatch(/error="invalid_token"/);
    expect(await response.json()).toEqual({ error: 'invalid_token' });
  });

  it('401 without a token, 400 for a malformed body', async () => {
    const { api } = await setup();
    expect((await api.session(sessionRequest(undefined, { origin: HOST, system: 'acme--fluent2' }))).status).toBe(401);
    expect((await api.session(sessionRequest(await minted(api), { origin: `${HOST}/`, system: 'acme--fluent2' }))).status).toBe(400);
    expect((await api.session(sessionRequest(await minted(api), { origin: HOST, system: '../x' }))).status).toBe(400);
  });

  it('403 for any caller but the panel origin', async () => {
    const { api } = await setup();
    const token = await minted(api);
    for (const origin of [HOST, 'https://evil.test', 'null', null]) {
      const response = await api.session(sessionRequest(token, { origin: HOST, system: 'acme--fluent2' }, { origin }));
      expect(response.status).toBe(403);
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    }
  });
});

describe('GET /.well-known/embed-jwks.json', () => {
  it('serves the public keys, cacheable and readable cross-origin without credentials', async () => {
    const { api, keys } = await setup();
    const response = await api.jwks(new Request(`${PANEL}/.well-known/embed-jwks.json`));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
    expect(await response.json()).toEqual({ keys: keys.publicKeys });
  });
});

describe('panel frame-ancestors', () => {
  it("is the tenant's allow-list for its design system, and 'none' otherwise", async () => {
    const { api } = await setup();
    expect(await api.panelFrameAncestors('acme--fluent2')).toBe(acme.allowedOrigins.join(' '));
    expect(await api.panelFrameAncestors('initech--fluent2')).toBe("'none'");
    expect(await api.panelFrameAncestors("acme--fluent2' https://evil.test")).toBe("'none'");
    expect(await api.panelFrameAncestors(null)).toBe("'none'");
  });
});
