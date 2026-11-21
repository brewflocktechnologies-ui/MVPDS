/**
 * Runtime theming in the lab. One built-in design system exists (Default), so the cases where "systems differ"
 * run on the lab that reads the stub platform (e2e/stub-platform.mjs, LAB_PLATFORM_URL) and compare Default with
 * the published tenants GitHub (#1F883D) and Brewflock (#8B5E3C). Everything else (dark mode, system mode,
 * stored selection, the pre-paint script, contrast) runs on the plain lab, which has no platform.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAB_PLATFORM_URL, STUB_URL } from './platform-env';

/** Default plus the stub platform's tenants (system id = tenant id). */
const SYSTEMS = ['default', 'github', 'brewflock'] as const;
const BRAND = { github: '#1F883D', brewflock: '#8B5E3C' } as const;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCREENSHOT_DIR = join(HERE, '..', 'screenshots');
const STORAGE_KEY = 'mvpds';
/** The lab dev server reuses a loaded catalogue for 1.5 s: wait it out after the stub changes. */
const REUSE_WINDOW_MS = 1700;

declare global {
  interface Window {
    __noReload?: boolean;
    __firstMode?: string;
  }
}

test.beforeEach(async ({ page }) => {
  // Fresh selection for every test (provider persists under storageKey "mvpds").
  await page.goto('/');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
});

async function primaryStyle(page: Page) {
  return page.getByTestId('primary-action').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { background: cs.backgroundColor, radius: cs.borderTopLeftRadius };
  });
}

/** Picks a tenant in the header picker (`default` is the Platform entry) and waits for its system. */
async function selectSystem(page: Page, system: string) {
  const tenant = system === 'default' ? 'platform' : system;
  await page.getByTestId(`tenant-option-${tenant}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', system);
  await expect(page.getByTestId(`tenant-option-${tenant}`)).toHaveAttribute('aria-pressed', 'true');
}

async function selectMode(page: Page, mode: 'light' | 'dark' | 'system') {
  await page.getByTestId(`mode-option-${mode}`).click();
  await expect(page.getByTestId(`mode-option-${mode}`)).toHaveAttribute('aria-pressed', 'true');
  if (mode !== 'system') await expect(page.locator('html')).toHaveAttribute('data-ds-mode', mode);
}

async function canvasStyle(page: Page) {
  return page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundColor,
    text: getComputedStyle(document.body).color,
    colorScheme: getComputedStyle(document.documentElement).colorScheme,
  }));
}

async function settle(page: Page) {
  // Move the pointer away so hover styles do not leak into screenshots.
  await page.mouse.move(0, 0);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** '#RRGGBB' to 'rgb(r, g, b)' as getComputedStyle reports it. */
function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

// ---------------------------------------------------------------------------
// The plain lab (no platform): Default only
// ---------------------------------------------------------------------------

test('dashboard loads and settings is reachable; Platform is the only tenant, and there is no Theme picker', async ({ page }) => {
  await expect(page.getByTestId('primary-action')).toBeVisible();
  await expect(page.getByTestId('tenant-name')).toHaveText('Platform');
  await expect(page.getByRole('group', { name: 'Tenant' }).getByRole('button')).toHaveText(['Platform']);
  await expect(page.getByTestId('tenant-option-platform')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Theme' })).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByTestId('settings-tenant-platform')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('nav-tokens').click();
  await expect(page.getByTestId('page-tokens')).toBeVisible();
});

test('full-page screenshots of Default, light and dark, are generated and differ', async ({ page }) => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  // Explicit modes so the baseline shots never depend on the OS / emulated scheme.
  await selectMode(page, 'light');
  await settle(page);
  const light = await page.screenshot({ fullPage: true, animations: 'disabled' });
  writeFileSync(join(SCREENSHOT_DIR, 'default.png'), light);

  await selectMode(page, 'dark');
  await settle(page);
  const dark = await page.screenshot({ fullPage: true, animations: 'disabled' });
  writeFileSync(join(SCREENSHOT_DIR, 'default-dark.png'), dark);
  expect(dark.equals(light), 'default dark screenshot equals its light one').toBe(false);
});

// ---------------------------------------------------------------------------
// Colour modes
// ---------------------------------------------------------------------------

test('colour mode switches at runtime without reload', async ({ page }) => {
  await page.evaluate(() => {
    window.__noReload = true;
  });

  await selectMode(page, 'light');
  const light = await canvasStyle(page);
  expect(light.colorScheme).toBe('light');

  await selectMode(page, 'dark');
  const dark = await canvasStyle(page);
  expect(dark.colorScheme).toBe('dark');
  expect(dark.body, 'canvas should change between light and dark').not.toBe(light.body);
  expect(dark.text, 'text colour should change between light and dark').not.toBe(light.text);

  // The Settings picker drives the same state.
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-mode-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'light');
  await expect(page.getByTestId('mode-option-light')).toHaveAttribute('aria-pressed', 'true');

  expect(await page.evaluate(() => window.__noReload)).toBe(true);
});

test('system mode follows prefers-color-scheme live, without reload', async ({ page }) => {
  await page.evaluate(() => {
    window.__noReload = true;
  });
  await selectMode(page, 'light');

  await page.emulateMedia({ colorScheme: 'dark' });
  // An explicit choice ignores the OS.
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'light');

  await selectMode(page, 'system');
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
  await expect(page.getByTestId('mode-resolved')).toContainText('Dark');
  const dark = await canvasStyle(page);
  expect(dark.colorScheme).toBe('dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'light');
  await expect(page.getByTestId('mode-resolved')).toContainText('Light');
  const light = await canvasStyle(page);
  expect(light.body).not.toBe(dark.body);

  expect(await page.evaluate(() => window.__noReload)).toBe(true);
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').mode, STORAGE_KEY),
  ).toBe('system');
});

test('stored mode is applied before React runs (no flash)', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ system: 'default', mode: 'dark' }));
    document.addEventListener('DOMContentLoaded', () => {
      window.__firstMode = document.documentElement.dataset.dsMode;
    });
  }, STORAGE_KEY);
  await page.goto('/');
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  expect(await page.evaluate(() => window.__firstMode)).toBe('dark');
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
  await expect(page.getByTestId('tenant-name')).toHaveText('Platform');
  await expect(page.getByTestId('mode-option-dark')).toHaveAttribute('aria-pressed', 'true');
});

test('a stored selection of a system that no longer exists falls back to Default and keeps the stored mode', async ({ page }) => {
  // The removed Material 3 / Fluent 2 presets and their fixture tenants: stale ids from an earlier lab.
  for (const gone of ['material3', 'fluent2', 'acme--fluent2', 'globex--default']) {
    await page.evaluate(([key, system]) => window.localStorage.setItem(key, JSON.stringify({ system, mode: 'dark' })), [STORAGE_KEY, gone]);
    await page.reload();
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
    await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
    await expect(page.getByTestId('tenant-name')).toHaveText('Platform');
  }
});

test('inline init script alone sets design system and mode (app bundle blocked)', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ system: 'default', mode: 'dark' }));
  }, STORAGE_KEY);
  // Block the React entry: whatever is on <html> now came from the pre-paint script.
  await page.route('**/src/main.tsx*', (route) => route.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-ds-mode', 'dark');
  await expect(html).toHaveAttribute('data-ds-system', 'default');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  expect(await page.locator('#root').evaluate((el) => el.childElementCount)).toBe(0);
});

test('inline init script resolves "system" from prefers-color-scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ system: 'default', mode: 'system' }));
  }, STORAGE_KEY);
  await page.route('**/src/main.tsx*', (route) => route.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
});

test('token inspector shows contrast checks for the current mode, and Default passes them all', async ({ page }) => {
  await page.getByTestId('nav-tokens').click();
  await selectMode(page, 'light');
  await expect(page.getByTestId('inspector-mode')).toHaveText('Light');
  await expect(page.getByTestId('inspector-tenant')).toHaveText('Platform');
  const rows = page.locator('[data-testid^="contrast-row-"]');
  expect(await rows.count()).toBeGreaterThan(0);
  const lightRatios = await page.locator('[data-testid^="contrast-ratio-"]').allTextContents();
  await expect(rows.and(page.locator('[data-pass="false"]'))).toHaveCount(0);

  await selectMode(page, 'dark');
  await expect(page.getByTestId('inspector-mode')).toHaveText('Dark');
  const darkRatios = await page.locator('[data-testid^="contrast-ratio-"]').allTextContents();
  expect(darkRatios).not.toEqual(lightRatios);
  await expect(rows.and(page.locator('[data-pass="false"]'))).toHaveCount(0);
});

test('token inspector shows exactly what tokens.css resolves on <html>, and the filter narrows the table', async ({ page }) => {
  await page.getByTestId('nav-tokens').click();
  await expect(page.getByTestId('page-tokens')).toBeVisible();
  const brand = (await page.getByTestId('token-value-color.brand.background').textContent()) ?? '';
  const applied = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ds-color-brand-background').trim());
  // No inline token values: tokens.css is the only source.
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--ds-color-brand-background'))).toBe('');
  expect(applied.toLowerCase()).toBe(brand.trim().toLowerCase());

  await page.getByTestId('token-filter').fill('radius');
  await expect(page.getByTestId('token-row-radius.control')).toBeVisible();
  await expect(page.getByTestId('token-row-color.brand.background')).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// Systems that differ: Default and the tenants published on the stub platform
// ---------------------------------------------------------------------------

test.describe('Default and published tenants', () => {
  test.use({ baseURL: LAB_PLATFORM_URL });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    // The starting tenants, and a catalogue the lab dev server has not cached from a different state.
    await request.post(`${STUB_URL}/__test/reset`);
    await new Promise((resolve) => setTimeout(resolve, REUSE_WINDOW_MS));
  });

  test('the tenant switches at runtime without reload and restyles the primary button', async ({ page }) => {
    await page.evaluate(() => {
      window.__noReload = true;
    });
    await selectMode(page, 'light');

    const styles: Record<string, { background: string; radius: string }> = {};
    for (const system of SYSTEMS) {
      await selectSystem(page, system);
      // The fill transitions: wait for the tenant's own colour before reading it.
      if (system !== 'default') await expect.poll(async () => (await primaryStyle(page)).background).toBe(hexToRgb(BRAND[system]));
      styles[system] = await primaryStyle(page);
    }
    expect(await page.evaluate(() => window.__noReload)).toBe(true);

    for (let i = 0; i < SYSTEMS.length; i++) {
      for (let j = i + 1; j < SYSTEMS.length; j++) {
        expect(styles[SYSTEMS[i]].background, `${SYSTEMS[i]} vs ${SYSTEMS[j]} background`).not.toBe(styles[SYSTEMS[j]].background);
      }
    }

    // Also via the richer Settings picker (HUMAN-VALIDATION steps 2-6).
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('settings-tenant-github').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
    await expect(page.getByTestId('settings-tenant-github')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('tenant-name')).toHaveText('GitHub');
    expect(await page.evaluate(() => window.__noReload)).toBe(true);
  });

  test('full-page screenshots per system are different', async ({ page }) => {
    await selectMode(page, 'light');
    const shots: Record<string, Buffer> = {};
    for (const system of SYSTEMS) {
      await selectSystem(page, system);
      await settle(page);
      shots[system] = await page.screenshot({ fullPage: true, animations: 'disabled' });
    }
    for (let i = 0; i < SYSTEMS.length; i++) {
      for (let j = i + 1; j < SYSTEMS.length; j++) {
        expect(shots[SYSTEMS[i]].equals(shots[SYSTEMS[j]]), `${SYSTEMS[i]} and ${SYSTEMS[j]} screenshots are identical`).toBe(false);
      }
    }
  });

  test('token inspector values change between systems', async ({ page }) => {
    await page.getByTestId('nav-tokens').click();
    await expect(page.getByTestId('page-tokens')).toBeVisible();
    await selectMode(page, 'light');

    const brand: Record<string, string> = {};
    for (const system of SYSTEMS) {
      await selectSystem(page, system);
      brand[system] = (await page.getByTestId('token-value-color.brand.background').textContent()) ?? '';
      // Inspector shows exactly what tokens.css resolves on <html> (no inline token values).
      const applied = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ds-color-brand-background').trim());
      expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--ds-color-brand-background'))).toBe('');
      expect(applied.toLowerCase()).toBe(brand[system].trim().toLowerCase());
    }
    expect(new Set(Object.values(brand)).size).toBe(SYSTEMS.length);
    expect(brand.github.toLowerCase()).toContain(BRAND.github.toLowerCase());
    // A published tenant says so: the tenant card names it, and the tokens are authored by the tenant over its base.
    await expect(page.getByTestId('inspector-tenant')).toHaveText('Brewflock Tech');
  });

  test('colour mode switches at runtime without reload, for every system', async ({ page }) => {
    await page.evaluate(() => {
      window.__noReload = true;
    });
    for (const system of SYSTEMS) {
      await selectSystem(page, system);

      await selectMode(page, 'light');
      const light = await canvasStyle(page);
      expect(light.colorScheme).toBe('light');

      await selectMode(page, 'dark');
      const dark = await canvasStyle(page);
      expect(dark.colorScheme).toBe('dark');
      expect(dark.body, `${system}: canvas should change between light and dark`).not.toBe(light.body);
      expect(dark.text, `${system}: text colour should change between light and dark`).not.toBe(light.text);
    }
    expect(await page.evaluate(() => window.__noReload)).toBe(true);
  });

  test('stored tenant selection is applied before React runs (no flash)', async ({ page }) => {
    await page.addInitScript((key) => {
      localStorage.setItem(key, JSON.stringify({ system: 'github', mode: 'dark' }));
      document.addEventListener('DOMContentLoaded', () => {
        window.__firstMode = document.documentElement.dataset.dsMode;
      });
    }, STORAGE_KEY);
    await page.goto('/');
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    expect(await page.evaluate(() => window.__firstMode)).toBe('dark');
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
    await expect(page.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('tenant-name')).toHaveText('GitHub');
    await expect.poll(async () => (await primaryStyle(page)).background).toBe(hexToRgb(BRAND.github));
  });

  test('the pre-paint script alone applies a stored tenant (app bundle blocked)', async ({ page }) => {
    await page.addInitScript((key) => {
      localStorage.setItem(key, JSON.stringify({ system: 'brewflock', mode: 'dark' }));
    }, STORAGE_KEY);
    await page.route('**/src/main.tsx*', (route) => route.abort());
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'brewflock');
  });

  test('tenant x dark: the brand fill is the tenant\'s own in dark mode, in the inspector too', async ({ page }) => {
    await selectSystem(page, 'brewflock');
    await selectMode(page, 'dark');
    const applied = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ds-color-brand-background').trim());
    expect(applied.toLowerCase()).toBe(BRAND.brewflock.toLowerCase());
    expect((await primaryStyle(page)).background).toBe(hexToRgb(BRAND.brewflock));

    await page.getByTestId('nav-tokens').click();
    await expect(page.getByTestId('inspector-mode')).toHaveText('Dark');
    await expect(page.getByTestId('token-value-color.brand.background')).toHaveText(new RegExp(BRAND.brewflock, 'i'));
  });
});
