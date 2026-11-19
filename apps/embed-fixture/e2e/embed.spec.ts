/**
 * Chat embed acceptance tests against the built embed and the token CDN.
 *   AT-14  hostile host: the widget renders and computes exactly as on a clean page
 *          (and as its tokens say), with native scoped registries and without them,
 *          in LTR and RTL.
 *   AT-15  iframe panel: same tokens as the launcher, origin / source / schema checks,
 *          mode propagation, token handoff (stub auth), strict CSP.
 *   Robustness: double load, a panel that never loads, a sabotaged host page.
 *   Keyboard and axe on the launcher and the panel.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { panelCsp } from '../cdn-server';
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

test('loads only the loader, the pointer, the tokens and the launcher chunks before the panel opens (no polyfill)', async ({ page }) => {
  for (const registry of ['native', 'fallback'] as const) {
    const requests: string[] = [];
    const record = (request: { url: () => string }) => request.url().startsWith(CDN) && requests.push(new URL(request.url()).pathname);
    page.on('request', record);
    if (registry === 'fallback') await useRegistry(page, registry);
    await openHost(page, '/clean.html', registry);
    await page.waitForLoadState('networkidle');
    page.off('request', record);
    expect(requests.map((path) => path.replace(/-[\w-]{8}\.js$/, '-[hash].js')).sort()).toEqual([
      '/ds/acme--fluent2/0.1.0/tokens.json',
      '/ds/acme--fluent2/current.json',
      '/embed/v1/assets/chunk-[hash].js',
      '/embed/v1/assets/launcher-[hash].js',
      '/embed/v1/loader.js',
    ]);
  }
});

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
      () =>
        new Promise<void>((resolve) => {
          const frame = document.createElement('iframe');
          frame.src = 'http://127.0.0.1:5174/foreign.html';
          frame.onload = () => resolve();
          document.body.append(frame);
        }),
    );
    // The page itself posts a well-formed `close` (right schema, wrong origin and source).
    await page.evaluate(() => window.postMessage({ protocol: 'ds-chat', version: 1, type: 'close' }, '*'));
    await page.waitForTimeout(250);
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
    await page.waitForTimeout(250);
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'light');

    // The same message from the real parent is accepted, so the channel is live.
    await postToPanel(page, { protocol: 'ds-chat', version: 1, type: 'mode', mode: 'dark' });
    await expect(panelMode(page)).toHaveAttribute('data-ds-mode', 'dark');
  });

  test('the host token reaches the panel (stub auth); without one the composer stays disabled', async ({ page }) => {
    await openHost(page, '/clean.html');
    await page.evaluate(() => {
      (window as unknown as Hostish).dsChat = { getToken: () => undefined };
    });
    await launcherButton(page).click();
    await expect(panelElement(page)).toBeVisible();
    await expect(panelContent(page).locator('ds-chat-composer')).toHaveAttribute('disabled');

    await openHost(page, '/clean.html');
    await openPanel(page);
    expect(await tokenRequests(page)).toBe(1);
    const panel = panelContent(page);
    await panel.getByRole('textbox', { name: 'Message' }).fill('Where is my order?');
    await panel.getByRole('textbox', { name: 'Message' }).press('Enter');
    await expect(panel.locator('ds-message-bubble[sender="own"]')).toContainText('Where is my order?');
  });

  test('the panel runs under a strict CSP without violations', async ({ page, request }) => {
    const response = await request.get(`${CDN}/embed/v1/panel.html`);
    expect(response.headers()['content-security-policy']).toBe(panelCsp(['http://localhost:5174']));
    expect(response.headers()['content-security-policy']).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors http://localhost:5174",
    );
    expect(await response.text()).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>|<style|\sstyle=/i);

    const { pageErrors, consoleErrors } = watchErrors(page);
    await openHost(page, '/clean.html');
    await openPanel(page);
    await expect(panelContent(page).locator('ds-chat-header')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(consoleErrors.filter((text) => /content security policy|refused to/i.test(text))).toEqual([]);
  });

  test('the CDN serves the cache policy and hides build metadata', async ({ request }) => {
    const pointer = await request.get(`${CDN}/ds/acme--fluent2/current.json`);
    expect(pointer.headers()['cache-control']).toBe('public, max-age=60, stale-while-revalidate=300');
    const { version } = (await pointer.json()) as { version: string };
    const tokens = await request.get(`${CDN}/ds/acme--fluent2/${version}/tokens.json`);
    expect(tokens.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(tokens.headers()['access-control-allow-origin']).toBe('*');
    expect((await request.get(`${CDN}/embed/v1/.vite/manifest.json`)).status()).toBe(404);
  });
});

test.describe('robustness', () => {
  test('a loader that runs twice mounts one widget', async ({ page }) => {
    await openHost(page, '/clean.html');
    await page.evaluate(
      (src) =>
        new Promise<void>((resolve) => {
          const again = document.createElement('script');
          Object.assign(again.dataset, { system: 'acme--fluent2', mode: 'system', dir: 'ltr' });
          again.src = src;
          again.onload = () => resolve();
          document.head.append(again);
        }),
      `${CDN}/embed/v1/loader.js`,
    );
    await page.waitForTimeout(500);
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
});

test.describe('keyboard', () => {
  test('Enter or Space opens, focus moves into the panel, Escape closes and returns focus', async ({ page, browserName }) => {
    await openHost(page, '/clean.html');
    const launcher = launcherButton(page);
    await launcher.focus();
    await expect(launcher).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');

    const message = panelContent(page).getByRole('textbox', { name: 'Message' });
    /** Focus is in the panel: on the message field, or (WebKit) on the panel frame itself. */
    const expectFocusInPanel = async () => {
      if (browserName === 'webkit') {
        // WebKit ignores programmatic focus inside a cross-origin frame without user
        // activation there, so the loader focuses the frame and Tab continues inside.
        const frame = await panelFrame(page);
        await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
      } else {
        await expect(message).toBeFocused();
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

    // Escape on the launcher (panel open) closes too.
    await launcher.click();
    await expectFocusInPanel();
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
    await page.waitForTimeout(250);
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
  }
});
