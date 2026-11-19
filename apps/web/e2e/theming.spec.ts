import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const THEMES = ['default', 'material3', 'fluent2'] as const;
const SCREENSHOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'screenshots');

declare global {
  interface Window {
    __noReload?: boolean;
  }
}

test.beforeEach(async ({ page }) => {
  // Fresh selection for every test (provider persists under storageKey "mvpds").
  await page.goto('/');
  await page.evaluate(() => window.localStorage.removeItem('mvpds'));
  await page.reload();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
});

async function primaryStyle(page: Page) {
  return page.getByTestId('primary-action').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { background: cs.backgroundColor, radius: cs.borderTopLeftRadius };
  });
}

async function selectTheme(page: Page, theme: string) {
  await page.getByTestId(`theme-option-${theme}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-ds-theme', theme);
}

async function selectTenant(page: Page, tenant: string) {
  await page.getByTestId(`tenant-option-${tenant}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-ds-tenant', tenant);
}

test('dashboard loads and settings is reachable', async ({ page }) => {
  await expect(page.getByTestId('primary-action')).toBeVisible();
  await expect(page.getByTestId('tenant-name')).toHaveText('Platform');
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('page-settings')).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByTestId('nav-tokens').click();
  await expect(page.getByTestId('page-tokens')).toBeVisible();
});

test('theme switches at runtime without reload and restyles the primary button', async ({ page }) => {
  await page.evaluate(() => {
    window.__noReload = true;
  });

  const styles: Record<string, { background: string; radius: string }> = {};
  for (const theme of THEMES) {
    await selectTheme(page, theme);
    await expect(page.getByTestId(`theme-option-${theme}`)).toHaveAttribute('aria-pressed', 'true');
    styles[theme] = await primaryStyle(page);
  }

  expect(await page.evaluate(() => window.__noReload)).toBe(true);

  for (let i = 0; i < THEMES.length; i++) {
    for (let j = i + 1; j < THEMES.length; j++) {
      const a = styles[THEMES[i]];
      const b = styles[THEMES[j]];
      expect(a.background, `${THEMES[i]} vs ${THEMES[j]} background`).not.toBe(b.background);
      expect(a.radius, `${THEMES[i]} vs ${THEMES[j]} radius`).not.toBe(b.radius);
    }
  }

  // Also via the richer Settings picker (HUMAN-VALIDATION steps 2-6).
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-theme-material3').click();
  await expect(page.locator('html')).toHaveAttribute('data-ds-theme', 'material3');
  expect(await page.evaluate(() => window.__noReload)).toBe(true);
});

test('tenant switches at runtime without reload', async ({ page }) => {
  await page.evaluate(() => {
    window.__noReload = true;
  });

  const before = await primaryStyle(page);
  const nameBefore = await page.getByTestId('tenant-name').textContent();

  await selectTenant(page, 'acme');
  await expect(page.getByTestId('tenant-name')).not.toHaveText(nameBefore ?? '');
  await expect(page.getByTestId('tenant-name')).toHaveText('Acme Corp');
  const acme = await primaryStyle(page);
  expect(acme.background).not.toBe(before.background);

  await selectTenant(page, 'globex');
  await expect(page.getByTestId('tenant-name')).toHaveText('Globex');
  const globex = await primaryStyle(page);
  expect(globex.background).not.toBe(before.background);
  expect(globex.background).not.toBe(acme.background);

  expect(await page.evaluate(() => window.__noReload)).toBe(true);
});

test('full-page screenshots per theme are generated and differ', async ({ page }) => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await selectTenant(page, 'platform');

  const shots: Record<string, Buffer> = {};
  const pixels: Record<string, string> = {};
  for (const theme of THEMES) {
    await selectTheme(page, theme);
    // Move the pointer away so hover styles do not leak into screenshots.
    await page.mouse.move(0, 0);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const buf = await page.screenshot({ fullPage: true, animations: 'disabled' });
    writeFileSync(join(SCREENSHOT_DIR, `${theme}.png`), buf);
    shots[theme] = buf;
    // A sampled "pixel": the rendered primary button fill.
    pixels[theme] = (await primaryStyle(page)).background;
  }

  for (let i = 0; i < THEMES.length; i++) {
    for (let j = i + 1; j < THEMES.length; j++) {
      const a = THEMES[i];
      const b = THEMES[j];
      expect(shots[a].equals(shots[b]), `${a} and ${b} screenshots are identical`).toBe(false);
      const differs = shots[a].length !== shots[b].length || pixels[a] !== pixels[b];
      expect(differs, `${a} and ${b} have same byte length and same sampled primary colour`).toBe(true);
    }
  }
});

test('token inspector values change between themes', async ({ page }) => {
  await page.getByTestId('nav-tokens').click();
  await expect(page.getByTestId('page-tokens')).toBeVisible();

  const brand: Record<string, string> = {};
  const radius: Record<string, string> = {};
  for (const theme of THEMES) {
    await selectTheme(page, theme);
    brand[theme] = (await page.getByTestId('token-value-color.brand.background').textContent()) ?? '';
    radius[theme] = (await page.getByTestId('token-value-radius.control').textContent()) ?? '';
    // Inspector shows exactly what the engine applied to <html>.
    const applied = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--ds-color-brand-background').trim(),
    );
    expect(applied.toLowerCase()).toBe(brand[theme].trim().toLowerCase());
  }

  expect(new Set(Object.values(brand)).size).toBe(THEMES.length);
  expect(new Set(Object.values(radius)).size).toBe(THEMES.length);

  // Filter narrows the table.
  await page.getByTestId('token-filter').fill('radius');
  await expect(page.getByTestId('token-row-radius.control')).toBeVisible();
  await expect(page.getByTestId('token-row-color.brand.background')).toHaveCount(0);
});
