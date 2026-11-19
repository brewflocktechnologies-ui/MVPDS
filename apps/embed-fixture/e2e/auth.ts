/** Embed auth helpers: real tokens from the fixture's backends, forged ones signed with the test-only platform key. */
import { randomUUID } from 'node:crypto';
import { EMBED_ALG, EMBED_API_PATHS, EMBED_AUDIENCE, EMBED_TOKEN_TTL_SECONDS, EMBED_TOKEN_TYPE } from '@ds/embed-auth';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { importJWK, SignJWT, type JWTPayload } from 'jose';
import { HOST_TOKEN_PATH } from '../host-backend';
import { ACME_TENANT_SECRET, fixtureSigningJwk, ISSUER } from '../platform';
import { CDN_ORIGIN, HOST_ORIGIN } from '../ports';

export const SESSION_PATH = EMBED_API_PATHS.session;

/** A token from the host's backend, exactly as the host page gets it. */
export async function hostToken(request: APIRequestContext): Promise<string> {
  const response = await request.post(`${HOST_ORIGIN}${HOST_TOKEN_PATH}`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { token: string }).token;
}

/** A real token from our token endpoint, called as acme's backend would (server to server). */
export async function mintedToken(request: APIRequestContext, origin: string): Promise<string> {
  const response = await request.post(`${CDN_ORIGIN}${EMBED_API_PATHS.token}`, {
    headers: { Authorization: `Bearer ${ACME_TENANT_SECRET}` },
    data: { tenant: 'acme', sub: 'user-123', origin },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { token: string }).token;
}

/** A token signed with the platform key, with any claims: what a buggy or compromised minter could produce. */
export async function forgedToken(overrides: JWTPayload = {}): Promise<string> {
  const jwk = fixtureSigningJwk();
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: ISSUER,
    aud: EMBED_AUDIENCE,
    sub: 'user-123',
    tenant: 'acme',
    origin: HOST_ORIGIN,
    iat: now,
    exp: now + EMBED_TOKEN_TTL_SECONDS,
    jti: randomUUID(),
    ...overrides,
  })
    .setProtectedHeader({ alg: EMBED_ALG, kid: jwk.kid, typ: EMBED_TOKEN_TYPE })
    .sign(await importJWK(jwk, EMBED_ALG));
}

/** Flips one character of the signature. */
export function tamper(token: string): string {
  const [header, payload, signature] = token.split('.');
  const i = 5;
  return `${header}.${payload}.${signature.slice(0, i)}${signature[i] === 'A' ? 'B' : 'A'}${signature.slice(i + 1)}`;
}

/**
 * Makes the host page's `getToken()` return `tokens` in turn, then defer to
 * the real one (the host backend). Records each call's `refresh` flag in
 * `window.dsChatRefreshFlags`.
 */
export async function useHostTokens(page: Page, tokens: (string | undefined)[]): Promise<void> {
  await page.evaluate((queue) => {
    type Host = Window & { dsChat: { getToken: (r: { refresh: boolean }) => unknown }; dsChatRefreshFlags: boolean[] };
    const host = window as unknown as Host;
    const real = host.dsChat.getToken;
    host.dsChatRefreshFlags = [];
    host.dsChat = {
      getToken: (request) => {
        host.dsChatRefreshFlags.push(request.refresh);
        return queue.length > 0 ? queue.shift() : real(request);
      },
    };
  }, tokens);
}

export const refreshFlags = (page: Page) => page.evaluate(() => (window as unknown as { dsChatRefreshFlags: boolean[] }).dsChatRefreshFlags);

/** Statuses of the panel's session checks, in order. */
export function watchSessions(page: Page): number[] {
  const statuses: number[] = [];
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === SESSION_PATH) statuses.push(response.status());
  });
  return statuses;
}

/** Every URL requested (all frames) and every console message (all frames), to check tokens never leak there. */
export function watchLeaks(page: Page) {
  const urls: string[] = [];
  const console: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  page.on('console', (message) => console.push(message.text()));
  return {
    expectNoLeak(token: string) {
      expect(urls.length).toBeGreaterThan(0);
      expect(urls.filter((url) => url.includes(token) || url.includes(token.split('.')[2]))).toEqual([]);
      expect(console.filter((text) => text.includes(token) || text.includes(token.split('.')[2]))).toEqual([]);
    },
  };
}
