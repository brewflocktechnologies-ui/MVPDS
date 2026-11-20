/**
 * The chat embed end to end against the dashboard: the dashboard serves the embed
 * build, the panel and the embed auth API (PLATFORM_ORIGIN, 127.0.0.1), and a
 * tenant's site on a second local origin embeds it. That site's "backend" (a tiny
 * Node server in this test) mints tokens with the secret the Studio issued.
 */
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { E2E_EMBED_HOST_PORT, E2E_PLATFORM_ORIGIN } from '../playwright.config';
import { host, onboard, publish, submit, tokensOf } from './studio-helpers';

const TENANT = 'wonka';
const HOST_ORIGIN = `http://localhost:${E2E_EMBED_HOST_PORT}`;
/** The same pages on an origin the tenant does not allow (the snippet copied elsewhere). */
const FOREIGN_ORIGIN = `http://127.0.0.1:${E2E_EMBED_HOST_PORT}`;
const TOKEN_URL = `${E2E_PLATFORM_ORIGIN}/api/embed/token`;
const USER = { sub: 'user-42', name: 'Charlie Bucket' };

test.describe.configure({ mode: 'serial', timeout: 90_000 });
test.use({ colorScheme: 'light' });

/** The tenant site: one page with the snippet, and its backend's token endpoint (it holds the secret). */
const site = { secret: '', server: undefined as Server | undefined };

const mint = (secret: string, origin = HOST_ORIGIN) =>
  fetch(TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenant: TENANT, origin, ...USER }),
  });

const page = (origin: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Wonka shop</title>
<script>
  window.dsChat = { getToken: () => fetch('/backend/embed-token', { method: 'POST' }).then((r) => (r.ok ? r.json().then((b) => b.token) : undefined)) };
</script>
<script src="${E2E_PLATFORM_ORIGIN}/embed/v1/loader.js" data-system="${TENANT}" data-mode="light" async></script>
</head><body><main><h1>Wonka shop on ${origin}</h1></main></body></html>`;

test.beforeAll(async () => {
  site.server = createServer(async (req, res) => {
    const origin = `http://${req.headers.host}`;
    if (req.method === 'POST' && req.url === '/backend/embed-token') {
      // The backend binds each token to the page's own origin; the platform decides whether it is allowed.
      const response = await mint(site.secret, origin);
      const body = response.ok ? await response.text() : JSON.stringify({ error: 'token_unavailable' });
      res.writeHead(response.ok ? 200 : 502, { 'Content-Type': 'application/json' }).end(body);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(origin));
  });
  await new Promise<void>((resolve) => site.server!.listen(E2E_EMBED_HOST_PORT, resolve));
});

test.afterAll(async () => {
  await new Promise((resolve) => site.server?.close(resolve));
});

const launcher = (p: Page) => p.getByRole('button', { name: 'Chat' });
const panelFrame = (p: Page) => p.frameLocator('ds-chat-widget-v1 iframe');

test('a Studio admin allows the site and issues a secret; the site embeds the chat, authenticated, in the tenant brand', async ({ page: studio, browser }) => {
  await onboard(studio, TENANT, 'Wonka');
  await studio.goto(`${host(TENANT)}/studio`);
  await expect(studio.getByTestId('embed-not-ready')).toBeVisible();
  await submit(studio, 'Brand basics', 'Use these basics', 'Draft generated from your brand basics.');
  await publish(studio, '1.0.0');
  await studio.reload();
  await expect(studio.getByTestId('embed-not-ready')).toHaveCount(0);

  const allow = studio.getByRole('form', { name: 'Allow an origin' });
  await allow.getByLabel('Origin').fill('https://shop.example.com/path');
  await allow.getByRole('button', { name: 'Allow origin' }).click();
  await expect(allow.getByRole('status')).toContainText('not an exact origin');
  await allow.getByLabel('Origin').fill(HOST_ORIGIN);
  await allow.getByRole('button', { name: 'Allow origin' }).click();
  await expect(allow.getByRole('status')).toHaveText(`${HOST_ORIGIN} can now embed the chat.`);
  await expect(studio.getByTestId('embed-origins')).toContainText(HOST_ORIGIN);

  // Every Studio response from here on, to check where the secret appears.
  const responses: Promise<string>[] = [];
  studio.on('response', (r) => {
    if (new URL(r.url()).pathname === '/studio') responses.push(r.text().catch(() => ''));
  });
  await studio.getByTestId('embed-issue-key').click();
  const secret = await studio.getByTestId('embed-secret').inputValue();
  expect(secret).toMatch(/^[\w-]{43}$/);
  site.secret = secret;
  // Shown once: after a reload only the key id is listed.
  await studio.reload();
  await expect(studio.getByTestId('embed-secret')).toHaveCount(0);
  expect(await studio.content()).not.toContain(secret);
  // Exactly one response ever carried it: the issuing action's own (not the page, not a refresh).
  const bodies = await Promise.all(responses);
  expect(bodies.filter((body) => body.includes(secret))).toHaveLength(1);
  // Studio responses are never stored by caches.
  expect((await studio.request.get('/studio')).headers()['cache-control']).toContain('no-store');
  await expect(studio.getByTestId('embed-keys')).toContainText('key-');
  await expect(studio.getByTestId('embed-snippet')).toContainText(`${E2E_PLATFORM_ORIGIN}/embed/v1/loader.js" data-system="${TENANT}"`);

  // The tenant's site, in its own browser context.
  const context = await browser.newContext({ colorScheme: 'light' });
  const shop = await context.newPage();
  const session = shop.waitForResponse((r) => r.url() === `${E2E_PLATFORM_ORIGIN}/api/embed/session`);
  await shop.goto(HOST_ORIGIN);
  await launcher(shop).click();
  await expect(panelFrame(shop).locator('ds-chat-composer')).not.toHaveAttribute('disabled');
  const sessionResponse = await session;
  expect(sessionResponse.status()).toBe(200);
  expect(await sessionResponse.json()).toMatchObject({ tenant: TENANT, sub: USER.sub, name: USER.name });

  // The panel renders the tenant's published brand.
  const brand = tokensOf(TENANT, '1.0.0').light['color.brand.background'].toLowerCase();
  const frame = shop.frames().find((f) => f.url().startsWith(`${E2E_PLATFORM_ORIGIN}/embed/v1/panel.html`))!;
  expect((await frame.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ds-color-brand-background').trim())).toLowerCase()).toBe(brand);
  await context.close();
});

test('the token endpoint: a wrong secret is 401, a non-allow-listed origin is 403', async () => {
  expect((await mint('not-the-secret-0123456789012345678901234567')).status).toBe(401);
  const foreign = await mint(site.secret, 'https://evil.example');
  expect(foreign.status).toBe(403);
  expect(await foreign.json()).toEqual({ error: 'origin_not_allowed' });
  expect((await mint(site.secret)).status).toBe(200);
});

/** The panel's session exchange, called directly (as only the panel, on our origin, may). */
const exchange = (request: APIRequestContext, token: string, { origin = HOST_ORIGIN, from = E2E_PLATFORM_ORIGIN } = {}) =>
  request.post(`${E2E_PLATFORM_ORIGIN}/api/embed/session`, {
    headers: { Origin: from, Authorization: `Bearer ${token}` },
    data: { origin, system: TENANT },
  });

const mintedToken = async () => ((await (await mint(site.secret)).json()) as { token: string }).token;

test('the session endpoint: a token for another origin, a replayed token and a call from another origin are refused', async ({ request }) => {
  expect((await exchange(request, await mintedToken(), { origin: FOREIGN_ORIGIN })).status()).toBe(401);
  const token = await mintedToken();
  expect((await exchange(request, token)).status()).toBe(200);
  expect((await exchange(request, token)).status()).toBe(401); // the jti is spent
  expect((await exchange(request, await mintedToken(), { from: HOST_ORIGIN })).status()).toBe(403);
});

test('panel.html carries the tenant’s frame-ancestors and no-store; a non-allow-listed site gets no panel and no session', async ({ page: shop, request }) => {
  const panel = await request.get(`${E2E_PLATFORM_ORIGIN}/embed/v1/panel.html?system=${TENANT}`);
  expect(panel.status()).toBe(200);
  expect(panel.headers()['cache-control']).toBe('private, no-store');
  expect(panel.headers()['content-security-policy']).toContain(`frame-ancestors ${HOST_ORIGIN}`);
  expect(panel.headers()['content-security-policy']).toContain("connect-src 'self'");
  for (const system of ['default', 'nobody', "wonka 'self'"]) {
    const other = await request.get(`${E2E_PLATFORM_ORIGIN}/embed/v1/panel.html?system=${encodeURIComponent(system)}`);
    expect(other.headers()['content-security-policy'], system).toContain("frame-ancestors 'none'");
  }
  const loader = await request.get(`${E2E_PLATFORM_ORIGIN}/embed/v1/loader.js`);
  expect(loader.headers()['cache-control']).toBe('public, max-age=300');
  expect(loader.headers()['access-control-allow-origin']).toBe('*');
  for (const path of ['/embed/v1/%70anel.html', '/embed/v1/Panel.html', '/embed/v1/missing.js', '/embed/v1/..%2Fv1%2Fpanel.html']) {
    expect((await request.get(`${E2E_PLATFORM_ORIGIN}${path}`)).status(), path).toBe(404);
  }

  // In the browser: the frame is blocked, the panel never asks for a session, and the widget gives up.
  await shop.clock.install();
  const sessions: string[] = [];
  shop.on('request', (r) => {
    if (r.url().endsWith('/api/embed/session')) sessions.push(r.url());
  });
  await shop.goto(FOREIGN_ORIGIN);
  await launcher(shop).click();
  await expect(shop.locator('ds-chat-widget-v1 iframe')).toHaveCount(1);
  await shop.clock.runFor(8_000);
  await expect(launcher(shop)).toHaveAttribute('aria-expanded', 'false');
  await expect(shop.locator('ds-chat-widget-v1 iframe')).toHaveCount(0);
  expect(sessions).toEqual([]);
});

test('revoking a key: it mints nothing more, and a token it minted before is refused; the JWKS is public keys only', async ({ page: studio, request }) => {
  const mintedBefore = await mintedToken();
  await studio.goto(`${host(TENANT)}/studio`);
  const keyId = ((await studio.getByTestId('embed-keys').textContent()) ?? '').match(/key-\d{8}-[0-9a-f]{8}/)![0];
  await studio.getByTestId(`embed-revoke-${keyId}`).click();
  await expect(studio.getByTestId('embed-keys')).toHaveCount(0);
  // The revoked key's row (and its form) is gone: focus moves to the embed settings, not the page body.
  await expect(studio.locator('#embed-settings')).toBeFocused();
  expect((await mint(site.secret)).status).toBe(401);
  // The token carries the id of the key that minted it (`tkid`): revoked with it.
  expect((await exchange(request, mintedBefore)).status()).toBe(401);

  const jwks = await request.get(`${E2E_PLATFORM_ORIGIN}/.well-known/embed-jwks.json`);
  expect(jwks.status()).toBe(200);
  expect(jwks.headers()['access-control-allow-origin']).toBe('*');
  const { keys } = (await jwks.json()) as { keys: Record<string, unknown>[] };
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) {
    expect(Object.keys(key).sort()).toEqual(['alg', 'crv', 'kid', 'kty', 'use', 'x']);
    expect(key).not.toHaveProperty('d');
  }
});
