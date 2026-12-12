/**
 * Chat embed acceptance tests against the built embed and the token CDN.
 *   AT-14  hostile host: the widget renders and computes exactly as on a clean page
 *          (and as its tokens say), with native scoped registries and without them,
 *          in LTR and RTL.
 *   AT-15  iframe panel: same tokens as the launcher, origin / source / schema checks,
 *          mode propagation, strict CSP; real auth: an origin-bound JWT from the host's
 *          backend, rejected when expired (then refreshed), mis-bound, tampered or
 *          for another audience or tenant; per-tenant frame-ancestors; no token leaks.
 *   Robustness: double load, a panel that never loads, a sabotaged host page.
 *   Launcher hint and greeting: shown until the chat is opened, then retired.
 *   Chat window settings (data-brand, data-welcome-*, …): the panel's copy and features.
 *   Keyboard and axe on the launcher, the greeting and the panel (default and configured).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import type { JWTPayload } from 'jose';
import { expect, test, type Frame, type Page, type TestInfo } from '@playwright/test';
import { panelCsp } from '@ds/embed/server';
import { FONT_FAMILY, fontPath } from '../font-system';
import { hostCsp } from '../host-csp';
import { ACME_OTHER_ORIGIN, ACME_TENANT_SECRET } from '../platform';
import { FOREIGN_ORIGIN, HOST_ORIGIN } from '../ports';
import {
  chunkedPost,
  forgedToken,
  hostToken,
  mintedToken,
  rawGet,
  refreshFlags,
  SESSION_ATTEMPTS,
  SESSION_PATH,
  tamper,
  useHostTokens,
  watchLeaks,
  watchSessions,
} from './auth';
import {
  CDN,
  launcherButton,
  launcherElement,
  launcherTokens,
  openHost,
  openPanel,
  panelContent,
  panelElement,
  panelFrame,
  panelTokens,
  publishedTokens,
  rgb,
  screenshotOptions,
  startButton,
  useRegistry,
  widgets,
  widgetStyles,
  type Registry,
} from './widget';

test.use({ colorScheme: 'light' });

type Hostish = Window & { dsChatTokenRequests: number; dsChat: unknown };
const tokenRequests = (page: Page) => page.evaluate(() => (window as unknown as Hostish).dsChatTokenRequests);

/** Collects uncaught page errors and console errors (all frames) for the test. */
function watchErrors(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.stack || error.message));
  page.on('console', (message) => message.type() === 'error' && consoleErrors.push(message.text()));
  return { pageErrors, consoleErrors };
}

/**
 * Stores a clean-page screenshot as the baseline the hostile page is compared
 * against. Refuses to run when snapshots may be updated: `-u` would otherwise
 * overwrite the clean baseline with the hostile screenshot and pass.
 */
function saveBaseline(testInfo: TestInfo, name: string, png: Buffer): void {
  expect(testInfo.config.updateSnapshots, 'AT-14 compares two live pages; run it without --update-snapshots').toBe('none');
  const path = testInfo.snapshotPath(name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, png);
}

const AT14 = { maxDiffPixelRatio: 0.001 };

for (const registry of ['native', 'fallback'] as const satisfies Registry[]) {
  for (const dir of ['ltr', 'rtl'] as const) {
    test(`AT-14: hostile host matches the clean page (${registry} registries, ${dir})`, async ({ page }, testInfo) => {
      await useRegistry(page, registry);
      const variant = dir === 'rtl' ? '-rtl' : '';
      if (registry === 'native') {
        const constructible = await page.evaluate(() => {
          try {
            return 'initialize' in CustomElementRegistry.prototype && Boolean(new CustomElementRegistry());
          } catch {
            return false;
          }
        });
        test.skip(!constructible, 'This engine has no constructible scoped registry yet; the fallback variant covers it.');
      }
      const name = (part: string) => `at14-${testInfo.project.name}-${registry}-${dir}-${part}.png`;
      const light = publishedTokens('light');

      await openHost(page, `/clean${variant}.html`, registry);
      await page.mouse.move(0, 0); // no hover state in either page's capture
      saveBaseline(testInfo, name('launcher'), await launcherElement(page).screenshot(screenshotOptions));
      const cleanClosed = await widgetStyles(page);
      await openPanel(page);
      saveBaseline(testInfo, name('panel'), await panelElement(page).screenshot(screenshotOptions));
      const cleanOpen = await widgetStyles(page);

      await openHost(page, `/hostile${variant}.html`, registry);
      await page.mouse.move(0, 0);
      // The page's own ds-button really is defined and rendered (the collision is real).
      await expect(page.getByRole('button', { name: 'Host button' })).toBeVisible();
      expect(await launcherElement(page).screenshot(screenshotOptions)).toMatchSnapshot(name('launcher'), AT14);
      const hostileClosed = await widgetStyles(page);
      expect(hostileClosed).toEqual(cleanClosed);
      await openPanel(page);
      expect(await panelElement(page).screenshot(screenshotOptions)).toMatchSnapshot(name('panel'), AT14);
      expect(await widgetStyles(page)).toEqual(cleanOpen);
      // For human review: the whole hostile page with the panel open.
      await page.screenshot({ path: testInfo.outputPath('hostile-page.png') });

      // Absolute checks: the values are the design system's, not just equal on both pages.
      expect(hostileClosed.control['background-color']).toBe(rgb(light['color.brand.background']));
      // The brand gradient (canonical 1.2.0): acme authors only its brand, so the gradient end is derived from
      // that brand (not inherited from Default's): every colour stop is acme's own.
      const stops = hostileClosed.control['background-image'].match(/rgba?\([^)]*\)/g) ?? [];
      expect(stops.length).toBeGreaterThan(0);
      for (const stop of stops) expect(stop).toBe(rgb(light['color.brand.background']));
      expect(light['color.brand.background-gradient-end']).toBe(light['color.brand.background']);
      const unquoted = (family: string) => family.replace(/["']/g, ''); // engines serialise quotes differently
      expect(unquoted(hostileClosed.root['font-family'])).toBe(unquoted(light['font.family.base']));
      expect(hostileClosed.root['font-size']).toBe(light['font.size.300']);
      expect(hostileClosed.root.visibility).toBe('visible');
      expect(hostileClosed.root['writing-mode']).toBe('horizontal-tb');
      expect(hostileClosed.root.direction).toBe(dir);

      // The widget docks at the inline end: the right edge in LTR, the left in RTL.
      const box = (await launcherElement(page).boundingBox())!;
      const viewport = page.viewportSize()!;
      if (dir === 'ltr') expect(box.x).toBeGreaterThan(viewport.width / 2);
      else expect(box.x + box.width).toBeLessThan(viewport.width / 2);
    });
  }
}

test('loads only the loader, the pointer, the tokens, the manifest and the launcher chunks before the panel opens (no polyfill)', async ({ page }) => {
  for (const registry of ['native', 'fallback'] as const) {
    const requests: string[] = [];
    const record = (request: { url: () => string }) => request.url().startsWith(CDN) && requests.push(new URL(request.url()).pathname);
    page.on('request', record);
    if (registry === 'fallback') await useRegistry(page, registry);
    await openHost(page, '/clean.html', registry);
    await page.waitForLoadState('networkidle');
    page.off('request', record);
    expect(requests.map((path) => path.replace(/-[\w-]{8}\.js$/, '-[hash].js')).sort()).toEqual([
      '/api/embed/config', // the chat widget settings (none saved: the snippet applies)
      '/ds/acme/1.0.0/manifest.json', // web fonts (the launcher chunk reads them)
      '/ds/acme/1.0.0/tokens.json',
      '/ds/acme/current.json',
      '/embed/v1/assets/chunk-[hash].js',
      '/embed/v1/assets/launcher-[hash].js',
      '/embed/v1/loader.js',
    ]);
  }
});

/**
 * Resolves once the messages already queued for `target`'s window have been delivered (a window's messages
 * arrive in order), so a check that something was ignored needs no fixed wait.
 */
const messagesSettled = (target: Page | Frame) =>
  target.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const token = `settled-${Math.random()}`;
        const onMessage = (event: MessageEvent) => {
          if (event.data !== token) return;
          window.removeEventListener('message', onMessage);
          resolve();
        };
        window.addEventListener('message', onMessage);
        window.postMessage(token, '*');
      }),
  );

/** Resolves after two rendered frames, so work scheduled by the last event has had its turn. */
const framesSettled = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

test.describe('AT-15: iframe panel', () => {
  async function postToPanel(page: Page, message: unknown): Promise<void> {
    await page.evaluate(
      ([data, origin]) => {
        const frame = document.querySelector('ds-chat-widget-v1')!.shadowRoot!.querySelector('iframe')!;
        frame.contentWindow!.postMessage(data, origin as string);
      },
      [message, CDN] as const,
    );
  }

  const panelMode = (page: Page) => panelContent(page).locator('html');

  test('panel tokens equal launcher tokens, and a mode switch propagates to the panel', async ({ page }) => {
    await openHost(page, '/clean.html');
    const frame = await openPanel(page);
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'light');
    const light = await launcherTokens(page);
    expect(Object.values(light).every(Boolean)).toBe(true);
    expect(await panelTokens(frame)).toEqual(light);

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'dark');
    const dark = await launcherTokens(page);
    expect(dark['--ds-color-surface-canvas']).not.toBe(light['--ds-color-surface-canvas']);
    expect(await panelTokens(frame)).toEqual(dark);
  });

  test('a mode change while the panel is still loading reaches it once ready', async ({ page }) => {
    await openHost(page, '/clean.html');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/embed/v1/panel.html*', async (route) => {
      await gate;
      await route.continue();
    });
    await launcherButton(page).click();
    await page.emulateMedia({ colorScheme: 'dark' });
    release();
    await expect(panelElement(page)).toBeVisible();
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'dark');
  });

  test('the loader ignores messages from a foreign origin, and from the page itself', async ({ page }) => {
    await openHost(page, '/clean.html');
    await openPanel(page);
    expect(await tokenRequests(page)).toBe(1);

    // A frame on another origin forges `close` and `token-request` to the host page.
    await page.evaluate(
      (src) =>
        new Promise<void>((resolve) => {
          const frame = document.createElement('iframe');
          frame.src = src;
          frame.onload = () => resolve();
          document.body.append(frame);
        }),
      `${FOREIGN_ORIGIN}/foreign.html`,
    );
    // The page itself posts a well-formed `close` (right schema, wrong origin and source).
    await page.evaluate(() => window.postMessage({ protocol: 'ds-chat', version: 1, type: 'close' }, '*'));
    await messagesSettled(page);
    await expect(panelElement(page)).toBeVisible();
    expect(await tokenRequests(page)).toBe(1);
  });

  test('the panel ignores invalid schemas and messages not from its parent', async ({ page }) => {
    await openHost(page, '/clean.html');
    const frame = await openPanel(page);
    for (const invalid of [
      { protocol: 'ds-chat', version: 1, type: 'mode', mode: 'purple' },
      { protocol: 'ds-chat', version: 2, type: 'mode', mode: 'dark' },
      { protocol: 'ds-chat', version: 1, type: 'mode', mode: 'dark', extra: true },
      { protocol: 'other', version: 1, type: 'mode', mode: 'dark' },
      { protocol: 'ds-chat', version: 1, type: 'theme', mode: 'dark' },
      'mode:dark',
    ]) {
      await postToPanel(page, invalid);
    }
    // Valid schema, but from the panel's own window and origin, not the parent.
    await frame.evaluate(() => window.postMessage({ protocol: 'ds-chat', version: 1, type: 'mode', mode: 'dark' }, '*'));
    await messagesSettled(frame);
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'light');

    // The same message from the real parent is accepted, so the channel is live.
    await postToPanel(page, { protocol: 'ds-chat', version: 1, type: 'mode', mode: 'dark' });
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'dark');
  });

  test('the panel runs under a strict CSP without violations', async ({ page, request }) => {
    const response = await request.get(`${CDN}/embed/v1/panel.html?system=acme`);
    expect(response.headers()['content-security-policy']).toBe(panelCsp(`${HOST_ORIGIN} ${ACME_OTHER_ORIGIN}`));
    expect(response.headers()['content-security-policy']).toBe(
      `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; frame-ancestors ${HOST_ORIGIN} https://acme.example`,
    );
    expect(await response.text()).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>|<style|\sstyle=/i);

    const { pageErrors, consoleErrors } = watchErrors(page);
    await openHost(page, '/clean.html');
    await openPanel(page);
    await expect(panelContent(page).locator('ds-chat-header')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(consoleErrors.filter((text) => /content security policy|refused to/i.test(text))).toEqual([]);
  });

  test('the panel walks welcome → conversation → end chat → closed → welcome; expand resizes the frame; popups toggle and return focus', async ({ page }) => {
    await openHost(page, '/clean.html');
    await launcherButton(page).click();
    const panel = panelContent(page);
    // The session's verified name greets the visitor.
    await expect(panel.getByRole('heading', { name: 'Hi Ada 👋' })).toBeVisible();
    await startButton(page).click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'chat');
    await expect(panel.locator('ds-message-bubble[sender="other"]')).toContainText('How can we help');

    const regular = (await panelElement(page).boundingBox())!;
    await panel.getByRole('button', { name: 'Expand chat' }).click();
    await expect(panelElement(page)).toHaveAttribute('data-size', 'large');
    await expect.poll(async () => (await panelElement(page).boundingBox())!.width).toBeGreaterThan(regular.width);
    // Expanded is wider only: the height stays.
    expect((await panelElement(page).boundingBox())!.height).toBeCloseTo(regular.height, 0);
    await panel.getByRole('button', { name: 'Collapse chat' }).click();
    await expect(panelElement(page)).toHaveAttribute('data-size', 'regular');

    // The options button toggles its menu: a second click closes it.
    const options = panel.getByRole('button', { name: 'Chat options' });
    await options.click();
    await expect(panel.getByRole('menu', { name: 'Chat options' })).toBeVisible();
    await options.click();
    await expect(panel.getByRole('menu')).toHaveCount(0);

    // Escape closes the options menu, not the panel, and focus returns to its button.
    await options.click();
    await expect(panel.getByRole('menu', { name: 'Chat options' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel.getByRole('menu')).toHaveCount(0);
    await expect(panelElement(page)).toBeVisible();
    await expect(options).toBeFocused();

    // Cancelling "End chat" returns focus to the options button.
    const dialog = panel.getByRole('dialog', { name: 'End chat' });
    await options.click();
    await panel.getByRole('menuitem', { name: 'End chat' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(options).toBeFocused();

    // Ending an expanded chat: the closed view takes focus, and a new chat starts in the regular frame.
    await panel.getByRole('button', { name: 'Expand chat' }).click();
    await expect(panelElement(page)).toHaveAttribute('data-size', 'large');
    await options.click();
    await panel.getByRole('menuitem', { name: 'End chat' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'End chat' }).click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'closed');
    const startNew = panel.getByRole('button', { name: 'Start a new chat' });
    await expect(startNew).toBeFocused();
    await startNew.click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'welcome');
    await expect(panelElement(page)).toHaveAttribute('data-size', 'regular');
    await expect(startButton(page)).toBeVisible();
  });

  test('the CDN serves the cache policy and hides build metadata', async ({ request }) => {
    const pointer = await request.get(`${CDN}/ds/acme/current.json`);
    expect(pointer.headers()['cache-control']).toBe('public, max-age=60, stale-while-revalidate=300');
    const { version } = (await pointer.json()) as { version: string };
    const tokens = await request.get(`${CDN}/ds/acme/${version}/tokens.json`);
    expect(tokens.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(tokens.headers()['access-control-allow-origin']).toBe('*');
    expect((await request.get(`${CDN}/embed/v1/.vite/manifest.json`)).status()).toBe(404);
  });
});

test.describe('AT-15: embed auth (origin-bound JWT)', () => {
  const message = (page: Page) => panelContent(page).getByRole('textbox', { name: 'Message' });
  const status = (page: Page) => panelContent(page).getByRole('status');

  /** Opens the panel without waiting for a session, and expects it to end signed out. */
  async function expectSignInRequired(page: Page): Promise<void> {
    await launcherButton(page).click();
    await expect(panelElement(page)).toBeVisible();
    await expect(status(page)).toHaveText('Sign-in required');
    await expect(panelContent(page).locator('main')).toHaveAttribute('data-auth', 'unauthenticated');
    await startButton(page).click();
    await expect(status(page)).toHaveText('Sign-in required');
    await expect(panelContent(page).locator('ds-chat-composer')).toHaveAttribute('disabled');
  }

  test('a valid JWT from the host backend authenticates; it never appears in a URL, console output or storage', async ({ page }) => {
    const leaks = watchLeaks(page);
    const handoff = page.waitForResponse((r) => r.url().includes('/host-api/embed-token'));
    const check = page.waitForRequest((r) => new URL(r.url()).pathname === SESSION_PATH);
    await openHost(page, '/clean.html');
    const frame = await openPanel(page);
    const { token } = (await (await handoff).json()) as { token: string };
    expect(token.split('.')).toHaveLength(3);

    // The panel sends the token in the Authorization header only, with the origin it bound.
    const sessionRequest = await check;
    expect(sessionRequest.method()).toBe('POST');
    expect(await sessionRequest.headerValue('authorization')).toBe(`Bearer ${token}`);
    expect(JSON.parse(sessionRequest.postData()!)).toEqual({ origin: HOST_ORIGIN, system: 'acme' });
    const session = (await (await sessionRequest.response())!.json()) as { sessionId: string };
    expect(session).toEqual({ sessionId: expect.stringMatching(/^[\w-]{43}$/), tenant: 'acme', sub: 'user-123', name: 'Ada Lovelace', expiresIn: expect.any(Number) });
    await expect(panelContent(page).locator('main')).toHaveAttribute('data-auth', 'authenticated');
    await expect(status(page)).toHaveCount(0);

    await message(page).fill('Where is my order?');
    await message(page).press('Enter');
    await expect(panelContent(page).locator('ds-message-bubble[sender="own"]')).toContainText('Where is my order?');

    leaks.expectNoLeak(token);
    leaks.expectNoLeak(session.sessionId);
    const stored = await frame.evaluate(() => {
      try {
        return [document.cookie, ...Object.values(localStorage), ...Object.values(sessionStorage)].join('');
      } catch {
        return document.cookie; // storage blocked in this third-party context
      }
    });
    expect(stored).toBe('');
  });

  test('an expired JWT is rejected and triggers a refresh that succeeds', async ({ page }) => {
    const now = Math.floor(Date.now() / 1000);
    const expired = await forgedToken({ iat: now - 16 * 60, exp: now - 60 });
    const leaks = watchLeaks(page);
    const sessions = watchSessions(page);
    await openHost(page, '/clean.html');
    await useHostTokens(page, [expired]);
    await openPanel(page);
    await expect.poll(() => sessions).toEqual([401, 200]);
    expect(await refreshFlags(page)).toEqual([false, true]);
    leaks.expectNoLeak(expired);
  });

  test('a token opens one panel session: replayed (e.g. a cached token after a reload) it gets 401, and the refresh recovers', async ({ page, request }) => {
    const token = await hostToken(request);
    await openHost(page, '/clean.html');
    await useHostTokens(page, [token]);
    await openPanel(page);

    const sessions = watchSessions(page);
    await openHost(page, '/clean.html'); // the host page reloads and hands over the same token
    await useHostTokens(page, [token]);
    await openPanel(page);
    await expect.poll(() => sessions).toEqual([401, 200]);
    expect(await refreshFlags(page)).toEqual([false, true]);

    // A stolen copy is no use either, even from outside a browser.
    const replay = await request.post(`${CDN}${SESSION_PATH}`, {
      headers: { Origin: CDN, Authorization: `Bearer ${token}` },
      data: { origin: HOST_ORIGIN, system: 'acme' },
    });
    expect(replay.status()).toBe(401);
  });

  test('a JWT minted for another allowed origin is rejected on this host', async ({ page, request }) => {
    const elsewhere = await mintedToken(request, ACME_OTHER_ORIGIN);
    const sessions = watchSessions(page);
    await openHost(page, '/clean.html');
    await useHostTokens(page, Array(SESSION_ATTEMPTS).fill(elsewhere));
    await expectSignInRequired(page);
    await expect.poll(() => sessions).toEqual(Array(SESSION_ATTEMPTS).fill(401));
    expect(await refreshFlags(page)).toEqual([false, ...Array(SESSION_ATTEMPTS - 1).fill(true)]);
  });

  test('a tampered signature is rejected', async ({ page, request }) => {
    const tampered = tamper(await hostToken(request));
    const sessions = watchSessions(page);
    await openHost(page, '/clean.html');
    await useHostTokens(page, Array(SESSION_ATTEMPTS).fill(tampered));
    await expectSignInRequired(page);
    await expect.poll(() => sessions).toEqual(Array(SESSION_ATTEMPTS).fill(401));
  });

  for (const [what, claims] of [
    ['a wrong audience', { aud: 'dashboard' }],
    ['an array audience', { aud: ['embed-panel', 'dashboard'] }],
    ['another tenant', { tenant: 'globex' }],
  ] as const) {
    test(`a JWT for ${what} is rejected`, async ({ page }) => {
      const wrong = await forgedToken(claims as JWTPayload);
      const sessions = watchSessions(page);
      await openHost(page, '/clean.html');
      await useHostTokens(page, Array(SESSION_ATTEMPTS).fill(wrong));
      await expectSignInRequired(page);
      await expect.poll(() => sessions).toEqual(Array(SESSION_ATTEMPTS).fill(401));
    });
  }

  for (const mode of ['light', 'dark'] as const) {
    test(`a visitor the host has no token for sees "Sign-in required", accessibly (${mode})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      const sessions = watchSessions(page);
      await openHost(page, '/clean.html');
      await useHostTokens(page, [undefined]);
      await expectSignInRequired(page);
      expect(sessions).toEqual([]);
      const axe = await new AxeBuilder({ page }).include('ds-chat-widget-v1').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(axe.violations).toEqual([]);
    });
  }

  test('the snippet copied to a non-allow-listed origin gets no panel and no session', async ({ page, request }) => {
    // frame-ancestors: the panel for acme's system may be framed only by acme's origins.
    const panel = (system: string) => request.get(`${CDN}/embed/v1/panel.html?system=${encodeURIComponent(system)}`);
    const ancestors = async (system: string) => /frame-ancestors ([^;]*)/.exec((await panel(system)).headers()['content-security-policy'])![1];
    expect(await ancestors('acme')).toBe(`${HOST_ORIGIN} ${ACME_OTHER_ORIGIN}`);
    expect(await ancestors('globex')).toBe('https://globex.example');
    expect(await ancestors('initech')).toBe("'none'");
    expect(await ancestors("acme 'self'")).toBe("'none'");

    // In the browser: the frame is blocked, the panel never asks for a session, and the widget gives up.
    await page.clock.install();
    const sessions = watchSessions(page);
    await openHost(page, `${FOREIGN_ORIGIN}/clean.html`);
    const launcher = launcherButton(page);
    await launcher.click();
    await expect(page.locator('ds-chat-widget-v1 iframe')).toHaveCount(1); // the ready timer is running
    await page.clock.runFor(8_000);
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('ds-chat-widget-v1 iframe')).toHaveCount(0);
    expect(sessions).toEqual([]);

    // Even with a valid acme token, a panel bound to the foreign origin would get no session.
    const response = await request.post(`${CDN}${SESSION_PATH}`, {
      headers: { Origin: CDN, Authorization: `Bearer ${await hostToken(request)}` },
      data: { origin: FOREIGN_ORIGIN, system: 'acme' },
    });
    expect(response.status()).toBe(401);
  });

  test('the API: tenant secrets authenticate the token endpoint, strict CORS, bounded bodies, public JWKS', async ({ request }) => {
    const token = (headers: Record<string, string>, origin = HOST_ORIGIN) =>
      request.post(`${CDN}/api/embed/token`, { headers, data: { tenant: 'acme', sub: 'user-123', origin } });
    expect((await token({})).status()).toBe(401);
    expect((await token({ Authorization: 'Bearer not-the-secret' })).status()).toBe(401);
    const unlisted = await token({ Authorization: `Bearer ${ACME_TENANT_SECRET}` }, FOREIGN_ORIGIN);
    expect(unlisted.status()).toBe(403);
    expect(unlisted.headers()['access-control-allow-origin']).toBeUndefined();

    // A chunked body over 4 KB (no Content-Length) is refused without being buffered.
    expect(await chunkedPost(`${CDN}/api/embed/token`, ACME_TENANT_SECRET, 5 * 1024)).toBe(413);

    const foreignCaller = await request.post(`${CDN}${SESSION_PATH}`, {
      headers: { Origin: HOST_ORIGIN, Authorization: `Bearer ${await hostToken(request)}` },
      data: { origin: HOST_ORIGIN, system: 'acme' },
    });
    expect(foreignCaller.status()).toBe(403);
    expect(foreignCaller.headers()['access-control-allow-origin']).toBeUndefined();

    // A CORS preflight gets nothing that would let a browser on another origin call the session endpoint.
    const preflight = await request.fetch(`${CDN}${SESSION_PATH}`, {
      method: 'OPTIONS',
      headers: { Origin: HOST_ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization, content-type' },
    });
    expect(preflight.status()).toBe(405);
    expect(Object.keys(preflight.headers()).filter((h) => h.startsWith('access-control-'))).toEqual([]);

    const jwks = await request.get(`${CDN}/.well-known/embed-jwks.json`);
    expect(jwks.headers()['access-control-allow-origin']).toBe('*');
    const { keys } = (await jwks.json()) as { keys: Record<string, string>[] };
    expect(keys.map((k) => [k.kid, k.alg, k.crv, 'd' in k])).toEqual([['test-only-fixture-2026-11', 'Ed25519', 'Ed25519', false]]);
  });

  test('the panel is served only under its canonical path, uncached, and always with its CSP', async ({ request }) => {
    const canonical = await request.get(`${CDN}/embed/v1/panel.html?system=acme`);
    expect(canonical.status()).toBe(200);
    expect(canonical.headers()['cache-control']).toBe('private, no-store');
    expect(canonical.headers()['content-security-policy']).toContain('frame-ancestors');
    for (const path of ['/embed/v1/%70anel.html', '/embed/v1/Panel.html', '/embed/v1/PANEL.HTML', '/embed/V1/panel.html', '/embed/v1//panel.html', '/embed/v1/panel.html%00', '/embed/v1/panel%2ehtml']) {
      const response = await rawGet(`${CDN}${path}?system=acme`);
      expect(response.status, path).toBe(404);
    }
  });

  test("neither origin serves the tenant secrets or the signing key, whatever the path or query", async ({ request }) => {
    const fixtureDir = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');
    const secretFiles = ['platform.ts', 'fixtures/platform-signing-key.test-only.json'];
    const probes = [
      ...['/platform.ts', '/../platform.ts', '/..%2fplatform.ts', '/%2e%2e/platform.ts', '/%2e%2e%2fplatform.ts'].map((path) => `${HOST_ORIGIN}${path}`),
      ...secretFiles.flatMap((file) => ['', '?raw', '?import&raw', '?inline', '?url', '?import'].map((query) => `${HOST_ORIGIN}/@fs/${fixtureDir}${file}${query}`)),
      ...['/embed/..%2f..%2f..%2f..%2fapps/embed-fixture/platform.ts', '/ds/%2e%2e/%2e%2e/%2e%2e/%2e%2e/apps/embed-fixture/platform.ts', '/fonts/..%2f..%2fplatform.ts', '/ds/..\\..\\..\\..\\apps\\embed-fixture\\platform.ts'].map(
        (path) => `${CDN}${path}`,
      ),
    ];
    for (const url of probes) {
      const response = await rawGet(url);
      expect(response.body, url).not.toContain(ACME_TENANT_SECRET);
      expect(response.body, url).not.toContain('"d"');
      expect(response.body, url).not.toContain('TENANT_SECRETS');
    }
  });
});

test.describe('web fonts', () => {
  /** Loads the family in this document and reports its faces' status and `document.fonts.check`. */
  const fontState = (target: Page | Frame) =>
    target.evaluate(async (family) => {
      await document.fonts.load(`16px "${family}"`);
      const faces = [...document.fonts].filter((face) => face.family.replace(/["']/g, '') === family);
      return { faces: faces.map((face) => face.status), check: document.fonts.check(`16px "${family}"`) };
    }, FONT_FAMILY);
  const unquoted = (family: string) => family.replace(/["']/g, '');

  test("the design system's web font is added once to the host page and to the panel, and both render with it", async ({ page }) => {
    const fontResponse = page.waitForResponse((r) => r.url().endsWith(fontPath()));
    await openHost(page, '/fonts.html');
    expect(await fontState(page)).toEqual({ faces: ['loaded'], check: true });
    const response = await fontResponse;
    expect(response.headers()['content-type']).toBe('font/woff2');
    expect(response.headers()['access-control-allow-origin']).toBe('*');
    const launcherFamily = await page.evaluate(() => getComputedStyle(document.querySelector('ds-chat-widget-v1')!.shadowRoot!.querySelector('.ds-root')!).fontFamily);
    expect(unquoted(launcherFamily)).toMatch(new RegExp(`^${FONT_FAMILY},`));

    const frame = await openPanel(page);
    expect(await fontState(frame)).toEqual({ faces: ['loaded'], check: true });
    expect(unquoted(await frame.evaluate(() => getComputedStyle(document.body).fontFamily))).toMatch(new RegExp(`^${FONT_FAMILY},`));
    // Added once to the host document.
    expect(await page.evaluate((family) => [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === family).length, FONT_FAMILY)).toBe(1);
  });

  for (const variant of ['strict-csp', 'strict-csp-nonce'] as const) {
    test(`a host under a strict CSP (${variant === 'strict-csp' ? 'allow-list' : "nonce + 'strict-dynamic'"}) runs the widget and panel with zero violations`, async ({ page, request }) => {
      const consoleLines: string[] = [];
      page.on('console', (line) => consoleLines.push(line.text()));
      const { pageErrors } = watchErrors(page);
      const policy = (await request.get(`/${variant}.html`)).headers()['content-security-policy'];
      if (variant === 'strict-csp') expect(policy).toBe(hostCsp());
      else expect(policy).toMatch(/script-src 'nonce-[\w+/=]+' 'strict-dynamic'/);
      await openHost(page, `/${variant}.html`);
      expect(await fontState(page)).toEqual({ faces: ['loaded'], check: true });
      const frame = await openPanel(page);
      expect(await fontState(frame)).toEqual({ faces: ['loaded'], check: true });
      await panelContent(page).getByRole('textbox', { name: 'Message' }).fill('Hello');
      await panelContent(page).getByRole('textbox', { name: 'Message' }).press('Enter');
      await expect(panelContent(page).locator('ds-message-bubble[sender="own"]')).toContainText('Hello');

      expect(await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)).toEqual([]);
      expect(consoleLines.filter((text) => /content.security.policy|refused to/i.test(text))).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('robustness', () => {
  test('a loader that runs twice mounts one widget', async ({ page }) => {
    await openHost(page, '/clean.html');
    await page.evaluate(
      (src) =>
        new Promise<void>((resolve) => {
          const again = document.createElement('script');
          Object.assign(again.dataset, { system: 'acme', mode: 'system', dir: 'ltr' });
          again.src = src;
          again.onload = () => resolve();
          document.head.append(again);
        }),
      `${CDN}/embed/v1/loader.js`,
    );
    await messagesSettled(page);
    await framesSettled(page);
    await expect(widgets(page)).toHaveCount(1);
    await openPanel(page);
    expect(await tokenRequests(page)).toBe(1);
  });

  test('a panel that never loads closes the widget again and returns focus', async ({ page }) => {
    await page.clock.install();
    await page.route('**/embed/v1/panel.html*', (route) => route.abort());
    const { pageErrors, consoleErrors } = watchErrors(page);
    await openHost(page, '/clean.html');
    const launcher = launcherButton(page);
    await launcher.click();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await page.clock.runFor(8_000);
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    await expect(launcher).toBeFocused();
    await expect(page.locator('ds-chat-widget-v1 iframe')).toHaveCount(0);
    expect(consoleErrors.some((text) => text.includes('[ds-chat] the conversation panel did not load'))).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('works on a page that wraps fetch, define and attachShadow and pollutes Object.prototype', async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(Object.prototype, { polluted: true, protocol: 'ds-chat', version: 1, type: 'close', token: 'forged', size: 'large' });
      const fetch = window.fetch;
      window.fetch = (...args) => fetch(...args);
      const define = CustomElementRegistry.prototype.define;
      CustomElementRegistry.prototype.define = function (...args) {
        return define.apply(this, args);
      };
      const attachShadow = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (init) {
        return attachShadow.call(this, init);
      };
    });
    const { pageErrors } = watchErrors(page);
    await openHost(page, '/hostile.html');
    await openPanel(page);
    await expect(panelElement(page)).toHaveAttribute('data-size', 'regular');
    expect(pageErrors).toEqual([]);
  });

  for (const [what, sabotage] of [
    ['fetch is broken', () => (window.fetch = () => Promise.reject(new TypeError('blocked by the page')))],
    [
      'customElements.define throws',
      () =>
        (CustomElementRegistry.prototype.define = () => {
          throw new Error('defining is not allowed here');
        }),
    ],
  ] as const) {
    test(`fails safely when ${what}: no widget, an error logged, the page unharmed`, async ({ page }) => {
      await page.addInitScript(sabotage);
      const { pageErrors, consoleErrors } = watchErrors(page);
      await page.goto('/clean.html');
      await expect.poll(() => consoleErrors.some((text) => text.includes('[ds-chat] the chat widget could not start'))).toBe(true);
      await expect(page.locator('ds-chat-widget-v1')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Clean host' })).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }

  test('one invalid setting in the snippet: the widget still starts, that setting at its default, with a warning', async ({ page }) => {
    // A hand-edited snippet (or a CMS rewriting it): the hint page's loader gets one launcher shape the widget does not
    // have, set as the parser inserts it (before the async script runs). Not by rewriting the page with route.fulfill:
    // Chromium then treats the page as non-local and blocks the loopback loader.
    await page.addInitScript(() => {
      new MutationObserver((records, observer) => {
        for (const node of records.flatMap((r) => [...r.addedNodes])) {
          if (node instanceof HTMLScriptElement && node.src.endsWith('/embed/v1/loader.js')) {
            node.dataset.launcherShape = 'hexagon';
            observer.disconnect();
          }
        }
      }).observe(document, { childList: true, subtree: true });
    });
    const warnings: string[] = [];
    page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
    const { pageErrors, consoleErrors } = watchErrors(page);
    await openHost(page, '/hint.html');
    // The valid settings still apply.
    await expect(page.getByRole('tooltip')).toHaveText('Chat with us');
    expect(warnings.filter((text) => text.includes('invalid data-launcher-shape "hexagon"'))).toHaveLength(1);
    // The refused one is its default.
    const shape = await widgets(page).evaluate((widget) => ([...widget.shadowRoot!.querySelectorAll('*')].find((el) => 'hintTone' in el) as unknown as { shape: string }).shape);
    expect(shape).toBe('circle');
    expect(consoleErrors.filter((text) => text.includes('[ds-chat]'))).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('keyboard', () => {
  test('Enter or Space opens, focus moves into the panel, Escape closes and returns focus', async ({ page, browserName }) => {
    await openHost(page, '/clean.html');
    const launcher = launcherButton(page);
    await launcher.focus();
    await expect(launcher).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');

    /** Focus is in the panel: on the welcome screen's start button, or (WebKit) on the panel frame itself. */
    const expectFocusInPanel = async () => {
      if (browserName === 'webkit') {
        // WebKit ignores programmatic focus inside a cross-origin frame without user
        // activation there, so the loader focuses the frame and Tab continues inside.
        const frame = await panelFrame(page);
        await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
      } else {
        await expect(startButton(page)).toBeFocused();
      }
    };

    await page.keyboard.press('Enter');
    await expectFocusInPanel();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(panelElement(page)).toBeHidden();
    await expect(launcher).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Space');
    await expectFocusInPanel();
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();

    // Opened with a pointer, focus is in the panel but not on the start button: no focus ring on a button the visitor
    // did not tab to. Escape on the launcher (panel open) closes too.
    await launcher.click();
    const frame = await panelFrame(page);
    await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
    await expect(startButton(page)).not.toBeFocused();
    await launcher.focus();
    await page.keyboard.press('Escape');
    await expect(panelElement(page)).toBeHidden();
  });

  test('Tab from the top of the page reaches the launcher', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit only Tab-focuses links and form fields by default (macOS behaviour, also in Playwright).');
    await openHost(page, '/clean.html');
    await page.keyboard.press('Tab');
    await expect(launcherButton(page)).toBeFocused();
  });

  test('Escape while an IME is composing does not close the panel', async ({ page }) => {
    await openHost(page, '/clean.html');
    const frame = await openPanel(page);
    await frame.evaluate(() => {
      const textarea = document.querySelector('ds-chat-composer')!.shadowRoot!.querySelector('.message')!.shadowRoot!.querySelector('textarea')!;
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, composed: true }));
    });
    await messagesSettled(frame);
    await messagesSettled(page);
    await expect(panelElement(page)).toBeVisible();
  });

  test('the panel close button closes and returns focus to the launcher', async ({ page }) => {
    await openHost(page, '/clean.html');
    await openPanel(page);
    await panelContent(page).getByRole('button', { name: 'Close chat' }).click();
    await expect(panelElement(page)).toBeHidden();
    await expect(launcherButton(page)).toBeFocused();
  });
});

test.describe('phone-sized screens', () => {
  const compact = (page: Page) => page.locator('ds-chat-widget-v1 .dock[data-compact]');

  test('narrower than the panel beside its margins, the open panel fills the screen with no expand; wider again, it is the regular window', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await openHost(page, '/hostile.html');
    await expect(compact(page)).toHaveCount(1);
    await launcherButton(page).click();
    const panel = panelContent(page);
    await startButton(page).click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'chat');
    await expect.poll(async () => panelElement(page).boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 700 });
    await expect(panel.getByRole('button', { name: 'Chat options' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Expand chat' })).toHaveCount(0);
    // The trigger is under the panel, out of reach: the panel's own close button closes it.
    await expect(launcherElement(page)).toBeHidden();

    // A wider screen (a rotation, a resized window): the regular window, with expand.
    await page.setViewportSize({ width: 1024, height: 700 });
    await expect(compact(page)).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Expand chat' })).toBeVisible();
    const box = (await panelElement(page).boundingBox())!;
    expect(box.width).toBeLessThan(1024 / 2);
    expect(box.x + box.width).toBeLessThan(1024);

    // Expanded, then narrow again: back to the regular size, filling the screen.
    await panel.getByRole('button', { name: 'Expand chat' }).click();
    await expect(panelElement(page)).toHaveAttribute('data-size', 'large');
    await page.setViewportSize({ width: 375, height: 700 });
    await expect(panelElement(page)).toHaveAttribute('data-size', 'regular');
    await expect.poll(async () => panelElement(page).boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 700 });

    await panel.getByRole('button', { name: 'Close chat' }).click();
    await expect(panelElement(page)).toBeHidden();
    await expect(launcherElement(page)).toBeVisible();
  });
});

test.describe('launcher hint', () => {
  test('shows until the visitor first opens the chat, and stays hidden after the panel closes', async ({ page }) => {
    await openHost(page, '/hint.html'); // data-hint="Chat with us" data-hint-trigger="always"
    const hint = page.getByRole('tooltip');
    await expect(hint).toHaveText('Chat with us');

    await launcherButton(page).click();
    await expect(panelElement(page)).toBeVisible();
    await expect(hint).toHaveCount(0);

    await panelContent(page).getByRole('button', { name: 'Close chat' }).click();
    await expect(panelElement(page)).toBeHidden();
    await expect(launcherButton(page)).toBeFocused();
    await expect(hint).toHaveCount(0);
  });
});

test.describe('greeting', () => {
  // greet.html: data-greet-heading="Need help with your order?" data-greet-delay="0" data-greet-input
  const HEADING = 'Need help with your order?';
  const greeting = (page: Page) => page.getByRole('region', { name: HEADING });

  test('the close button retires it for the page view, and focus moves to the launcher', async ({ page }) => {
    await openHost(page, '/greet.html');
    await expect(greeting(page)).toBeVisible();

    await greeting(page).getByRole('button', { name: 'Dismiss' }).click();
    await expect(greeting(page)).toHaveCount(0);
    await expect(launcherButton(page)).toBeFocused();

    await launcherButton(page).click();
    await expect(panelElement(page)).toBeVisible();
    await panelContent(page).getByRole('button', { name: 'Close chat' }).click();
    await expect(panelElement(page)).toBeHidden();
    await expect(greeting(page)).toHaveCount(0);
  });

  test('activating it opens the chat, and it does not come back after the panel closes', async ({ page }) => {
    await openHost(page, '/greet.html');
    await greeting(page).getByRole('button', { name: HEADING }).click();
    await expect(panelElement(page)).toBeVisible();
    await expect(greeting(page)).toHaveCount(0);

    await panelContent(page).getByRole('button', { name: 'Close chat' }).click();
    await expect(panelElement(page)).toBeHidden();
    await expect(greeting(page)).toHaveCount(0);
  });

  test('a first message typed in it opens the conversation with that message sent', async ({ page }) => {
    await openHost(page, '/greet.html');
    const field = greeting(page).getByRole('textbox', { name: 'Message' });
    await field.fill('Where is my parcel?');
    await field.press('Enter');

    await expect(panelElement(page)).toBeVisible();
    await expect(greeting(page)).toHaveCount(0);
    await expect(panelContent(page).locator('ds-message-bubble[sender="own"]')).toContainText('Where is my parcel?');
  });
});

test.describe('chat window settings', () => {
  // configured.html: data-brand="Acme" data-agent-name="Sarah" data-presence="online", the welcome card's copy, a
  // consent note, a powered-by footer, attachments, emoji and transcript off, End chat with its own copy.
  /** Opens configured.html's chat and starts the conversation from its welcome card. */
  async function openConfigured(page: Page) {
    await openHost(page, '/configured.html');
    await page.getByRole('button', { name: 'Chat with Acme' }).click();
    await expect(panelElement(page)).toBeVisible();
    const panel = panelContent(page);
    await panel.getByRole('button', { name: 'Talk to us' }).click();
    await expect(panel.locator('ds-chat-composer')).not.toHaveAttribute('disabled');
    return panel;
  }

  test('the names and the welcome card follow the attributes', async ({ page }) => {
    await openHost(page, '/configured.html');
    await page.getByRole('button', { name: 'Chat with Acme' }).click();
    await expect(page.locator('ds-chat-widget-v1 iframe')).toHaveAttribute('title', 'Chat with Acme');
    const panel = panelContent(page);
    await expect(panel.getByRole('heading', { name: 'Welcome to Acme' })).toBeVisible();
    await expect(panel.locator('ds-welcome-card')).toContainText('Our team replies in minutes.');
    await expect(panel.locator('ds-welcome-card')).toContainText('Usually replies in 5 minutes');
    await expect(panel.locator('ds-welcome-card')).toHaveAttribute('layout', 'boxed');

    await panel.getByRole('button', { name: 'Talk to us' }).click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'chat');
    await expect(panel.getByRole('heading', { name: 'Acme', exact: true })).toBeVisible();
    await expect(panel.locator('ds-chat-header')).toContainText('Sarah · Online');
    await expect(panel.locator('ds-message-bubble[sender="other"]')).toHaveAttribute('author', 'Sarah');
  });

  test('the composer, consent note and footer follow the attributes', async ({ page }) => {
    const panel = await openConfigured(page);
    const message = panel.getByRole('textbox', { name: 'Message' });
    await expect(message).toHaveAttribute('placeholder', 'Ask Acme anything');
    await expect(panel.getByRole('button', { name: 'Attach a file' })).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Add an emoji' })).toHaveCount(0);
    await expect(panel.locator('ds-chat-composer')).toHaveAttribute('send-icon', 'arrow-up');

    const link = panel.getByRole('link', { name: 'Acme' });
    await expect(link).toHaveAttribute('href', 'https://acme.example/about');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    const consent = panel.locator('ds-consent-banner');
    await expect(consent).toContainText('By chatting you agree to our terms.');
    await consent.getByRole('button', { name: 'Dismiss' }).click();
    await expect(consent).toHaveCount(0);

    await message.fill('Hello');
    await message.press('Enter');
    await expect(panel.locator('ds-message-bubble[sender="own"]')).toContainText('Hello');
  });

  test('the options menu has only the enabled items, and End chat uses its own copy', async ({ page }) => {
    const panel = await openConfigured(page);
    await panel.getByRole('button', { name: 'Chat options' }).click();
    const menu = panel.getByRole('menu', { name: 'Chat options' });
    await expect(menu.getByRole('menuitem')).toHaveCount(1);
    await expect(menu.getByRole('menuitem', { name: 'End chat' })).toBeVisible();

    await menu.getByRole('menuitem', { name: 'End chat' }).click();
    // The confirm dialog is named by its confirm label (the panel itself is a dialog named "Acme").
    const dialog = panel.getByRole('dialog', { name: 'Leave' });
    await expect(dialog).toContainText('Leave this conversation?');
    await dialog.getByRole('button', { name: 'Stay' }).click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'chat');

    await panel.getByRole('button', { name: 'Chat options' }).click();
    await panel.getByRole('menuitem', { name: 'End chat' }).click();
    await panel.getByRole('dialog', { name: 'Leave' }).getByRole('button', { name: 'Leave' }).click();
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'closed');
  });

  test('without the welcome card the chat opens on the conversation, with focus in the composer', async ({ page, browserName }) => {
    await openHost(page, '/no-welcome.html'); // data-welcome="false", no expand, transcript or End chat
    await launcherButton(page).click();
    const panel = panelContent(page);
    await expect(panel.locator('main')).toHaveAttribute('data-view', 'chat');
    await expect(panel.locator('ds-welcome-card')).toHaveCount(0);
    await expect(panel.locator('ds-message-bubble[sender="other"]')).toContainText('How can we help');
    if (browserName === 'webkit') {
      // WebKit ignores programmatic focus inside a cross-origin frame without user activation there: the loader
      // focuses the frame instead (see the keyboard test).
      const frame = await panelFrame(page);
      await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
    } else {
      await expect(panel.getByRole('textbox', { name: 'Message' })).toBeFocused();
    }
    // Nothing in the options menu: no options button; no expand button either.
    await expect(panel.getByRole('button', { name: 'Chat options' })).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Expand chat' })).toHaveCount(0);
  });
});

test.describe('axe (WCAG 2.2 A/AA)', () => {
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

  for (const mode of ['light', 'dark'] as const) {
    test(`launcher and panel have no violations (${mode})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      await openHost(page, '/clean.html');
      const closed = await new AxeBuilder({ page }).include('ds-chat-widget-v1').withTags(tags).analyze();
      expect(closed.violations).toEqual([]);

      await openPanel(page);
      const open = await new AxeBuilder({ page }).include('ds-chat-widget-v1').withTags(tags).analyze();
      expect(open.violations).toEqual([]);
      // The panel document itself was analysed (axe runs inside the frame).
      expect(open.passes.some((rule) => rule.id === 'color-contrast')).toBe(true);
      expect(open.passes.some((rule) => rule.id === 'frame-title')).toBe(true);
    });

    test(`the greeting has no violations (${mode})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      await openHost(page, '/greet.html');
      await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible();
      const results = await new AxeBuilder({ page }).include('ds-chat-widget-v1').withTags(tags).analyze();
      expect(results.violations).toEqual([]);
    });

    test(`the configured chat window has no violations (${mode})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      await openHost(page, '/configured.html');
      await page.getByRole('button', { name: 'Chat with Acme' }).click();
      const panel = panelContent(page);
      await expect(panel.getByRole('heading', { name: 'Welcome to Acme' })).toBeVisible();
      const welcome = await new AxeBuilder({ page }).include('ds-chat-widget-v1').withTags(tags).analyze();
      expect(welcome.violations).toEqual([]);

      await panel.getByRole('button', { name: 'Talk to us' }).click();
      await expect(panel.locator('ds-consent-banner')).toBeVisible();
      await expect(panel.getByRole('link', { name: 'Acme' })).toBeVisible();
      const chat = await new AxeBuilder({ page }).include('ds-chat-widget-v1').withTags(tags).analyze();
      expect(chat.violations).toEqual([]);
    });
  }
});
