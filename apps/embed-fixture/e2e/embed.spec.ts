/**
 * Chat embed acceptance tests against the built embed and the token CDN.
 *   AT-14  hostile host: the widget renders and computes exactly as on a clean page,
 *          with native scoped registries and with the polyfill, in LTR and RTL.
 *   AT-15  iframe panel: same tokens as the launcher, origin / source / schema checks,
 *          mode propagation, token handoff (stub auth).
 *   Keyboard and axe on the launcher and the panel.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  dock,
  launcherButton,
  launcherTokens,
  openHost,
  openPanel,
  panelContent,
  panelElement,
  panelTokens,
  screenshotOptions,
  useRegistry,
  widgetStyles,
  type Registry,
} from './widget';

test.use({ colorScheme: 'light' });

/** Stores a clean-page screenshot as the baseline the hostile page is compared against. */
function saveBaseline(testInfo: TestInfo, name: string, png: Buffer): void {
  const path = testInfo.snapshotPath(name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, png);
}

const AT14 = { maxDiffPixelRatio: 0.001 };

for (const registry of ['native', 'polyfill'] as const satisfies Registry[]) {
  for (const dir of ['ltr', 'rtl'] as const) {
    test(`AT-14: hostile host matches the clean page (${registry} registries, ${dir})`, async ({ page }, testInfo) => {
      await useRegistry(page, registry);
      const variant = dir === 'rtl' ? '-rtl' : '';
      const name = (state: string) => `at14-${registry}-${dir}-${state}.png`;

      await openHost(page, `/clean${variant}.html`, registry);
      saveBaseline(testInfo, name('closed'), await dock(page).screenshot(screenshotOptions));
      const cleanClosed = await widgetStyles(page);
      await openPanel(page);
      saveBaseline(testInfo, name('open'), await dock(page).screenshot(screenshotOptions));
      const cleanOpen = await widgetStyles(page);

      await openHost(page, `/hostile${variant}.html`, registry);
      // The page's own ds-button really is defined and rendered (the collision is real).
      await expect(page.getByRole('button', { name: 'Host button' })).toBeVisible();
      expect(await dock(page).screenshot(screenshotOptions)).toMatchSnapshot(name('closed'), AT14);
      expect(await widgetStyles(page)).toEqual(cleanClosed);
      await openPanel(page);
      expect(await dock(page).screenshot(screenshotOptions)).toMatchSnapshot(name('open'), AT14);
      expect(await widgetStyles(page)).toEqual(cleanOpen);
      // For human review: the whole hostile page with the panel open.
      await page.screenshot({ path: testInfo.outputPath('hostile-page.png') });

      // The widget docks at the inline end: the right edge in LTR, the left in RTL.
      const box = (await dock(page).boundingBox())!;
      const viewport = page.viewportSize()!;
      if (dir === 'ltr') expect(box.x + box.width).toBeGreaterThan(viewport.width / 2);
      else expect(box.x).toBeLessThan(viewport.width / 2);
      expect(cleanOpen.root.direction).toBe(dir);
    });
  }
}

test.describe('AT-15: iframe panel', () => {
  async function postToPanel(page: Page, message: unknown): Promise<void> {
    await page.evaluate((data) => {
      const frame = document.querySelector('ds-chat-widget-v1')!.shadowRoot!.querySelector('iframe')!;
      frame.contentWindow!.postMessage(data, 'http://localhost:5175');
    }, message);
  }

  const panelMode = (page: Page) => panelContent(page).locator('html');

  test('panel tokens equal launcher tokens, and a mode switch propagates to the panel', async ({ page }) => {
    await openHost(page, '/clean.html', 'native');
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

  test('the loader ignores messages from a foreign origin, and from the page itself', async ({ page }) => {
    await openHost(page, '/clean.html', 'native');
    await openPanel(page);
    expect(await page.evaluate(() => (window as unknown as { dsChatTokenRequests: number }).dsChatTokenRequests)).toBe(1);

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
    expect(await page.evaluate(() => (window as unknown as { dsChatTokenRequests: number }).dsChatTokenRequests)).toBe(1);
  });

  test('the panel ignores invalid schemas and messages not from its parent', async ({ page }) => {
    await openHost(page, '/clean.html', 'native');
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
    await openHost(page, '/clean.html', 'native');
    await page.evaluate(() => {
      (window as unknown as { dsChat: unknown }).dsChat = { getToken: () => undefined };
    });
    await launcherButton(page).click();
    await expect(panelElement(page)).toBeVisible();
    await expect(panelContent(page).locator('ds-chat-composer')).toHaveAttribute('disabled');

    await openHost(page, '/clean.html', 'native');
    await openPanel(page);
    expect(await page.evaluate(() => (window as unknown as { dsChatTokenRequests: number }).dsChatTokenRequests)).toBe(1);
    const panel = panelContent(page);
    await panel.getByRole('textbox', { name: 'Message' }).fill('Where is my order?');
    await panel.getByRole('textbox', { name: 'Message' }).press('Enter');
    await expect(panel.locator('ds-message-bubble[sender="own"]')).toContainText('Where is my order?');
  });

  test('the panel is served with frame-ancestors and the CDN with its cache policy', async ({ request }) => {
    const panel = await request.get('http://localhost:5175/embed/v1/panel.html');
    expect(panel.headers()['content-security-policy']).toBe('frame-ancestors http://localhost:5174');
    const pointer = await request.get('http://localhost:5175/ds/acme--fluent2/current.json');
    expect(pointer.headers()['cache-control']).toBe('public, max-age=60, stale-while-revalidate=300');
    const { version } = (await pointer.json()) as { version: string };
    const tokens = await request.get(`http://localhost:5175/ds/acme--fluent2/${version}/tokens.json`);
    expect(tokens.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(tokens.headers()['access-control-allow-origin']).toBe('*');
    expect((await request.get('http://localhost:5175/embed/v1/.vite/manifest.json')).status()).toBe(404);
  });
});

test.describe('keyboard', () => {
  test('Enter or Space opens, focus moves into the panel, Escape closes and returns focus', async ({ page }) => {
    await openHost(page, '/clean.html', 'native');
    const launcher = launcherButton(page);
    await page.keyboard.press('Tab');
    await expect(launcher).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Enter');
    const message = panelContent(page).getByRole('textbox', { name: 'Message' });
    await expect(message).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(panelElement(page)).toBeHidden();
    await expect(launcher).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Space');
    await expect(message).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();

    // Escape on the launcher (panel open) closes too.
    await launcher.click();
    await expect(message).toBeFocused();
    await launcher.focus();
    await page.keyboard.press('Escape');
    await expect(panelElement(page)).toBeHidden();
  });

  test('the panel close button closes and returns focus to the launcher', async ({ page }) => {
    await openHost(page, '/clean.html', 'native');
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
      await openHost(page, '/clean.html', 'native');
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
