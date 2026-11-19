import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const THEMES = ['default', 'material3', 'fluent2'] as const;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCREENSHOT_DIR = join(HERE, '..', 'screenshots');
const STORAGE_KEY = 'mvpds';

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

/** Preset × tenant compile to one design system: <tenant>--<preset>, or just <preset> for platform. */
async function selectTheme(page: Page, theme: string) {
  await page.getByTestId(`theme-option-${theme}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', new RegExp(`(^|--)${theme}$`));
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

async function selectTenant(page: Page, tenant: string) {
  await page.getByTestId(`tenant-option-${tenant}`).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-ds-system',
    tenant === 'platform' ? /^[a-z0-9]+$/ : new RegExp(`^${tenant}--`),
  );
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
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'material3');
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
  // Explicit Light so the baseline shots never depend on the OS / emulated scheme.
  await selectMode(page, 'light');

  const shots: Record<string, Buffer> = {};
  const pixels: Record<string, string> = {};
  for (const theme of THEMES) {
    await selectTheme(page, theme);
    await settle(page);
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
    // Inspector shows exactly what tokens.css resolves on <html> (no inline token values).
    const applied = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ds-color-brand-background').trim(),
    );
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--ds-color-brand-background'))).toBe('');
    expect(applied.toLowerCase()).toBe(brand[theme].trim().toLowerCase());
  }

  expect(new Set(Object.values(brand)).size).toBe(THEMES.length);
  expect(new Set(Object.values(radius)).size).toBe(THEMES.length);

  // Filter narrows the table.
  await page.getByTestId('token-filter').fill('radius');
  await expect(page.getByTestId('token-row-radius.control')).toBeVisible();
  await expect(page.getByTestId('token-row-color.brand.background')).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// Colour modes
// ---------------------------------------------------------------------------

test('colour mode switches at runtime without reload, for every theme', async ({ page }) => {
  await page.evaluate(() => {
    window.__noReload = true;
  });

  for (const theme of THEMES) {
    await selectTheme(page, theme);

    await selectMode(page, 'light');
    const light = await canvasStyle(page);
    expect(light.colorScheme).toBe('light');

    await selectMode(page, 'dark');
    const dark = await canvasStyle(page);
    expect(dark.colorScheme).toBe('dark');
    expect(dark.body, `${theme}: canvas should change between light and dark`).not.toBe(light.body);
    expect(dark.text, `${theme}: text colour should change between light and dark`).not.toBe(light.text);
  }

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
    localStorage.setItem(key, JSON.stringify({ system: 'acme--fluent2', mode: 'dark' }));
    document.addEventListener('DOMContentLoaded', () => {
      window.__firstMode = document.documentElement.dataset.dsMode;
    });
  }, STORAGE_KEY);
  await page.goto('/');
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  expect(await page.evaluate(() => window.__firstMode)).toBe('dark');
  await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'acme--fluent2');
  await expect(page.getByTestId('theme-option-fluent2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('tenant-name')).toHaveText('Acme Corp');
  await expect(page.getByTestId('mode-option-dark')).toHaveAttribute('aria-pressed', 'true');
});

test('inline init script alone sets design system and mode (app bundle blocked)', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ system: 'acme--fluent2', mode: 'dark' }));
  }, STORAGE_KEY);
  // Block the React entry: whatever is on <html> now came from the pre-paint script.
  await page.route('**/src/main.tsx*', (route) => route.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-ds-mode', 'dark');
  await expect(html).toHaveAttribute('data-ds-system', 'acme--fluent2');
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

test('dark full-page screenshots per theme are generated and differ', async ({ page }) => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await selectTenant(page, 'platform');

  const dark: Record<string, Buffer> = {};
  for (const theme of THEMES) {
    await selectTheme(page, theme);
    await selectMode(page, 'light');
    await settle(page);
    const light = await page.screenshot({ fullPage: true, animations: 'disabled' });

    await selectMode(page, 'dark');
    await settle(page);
    const buf = await page.screenshot({ fullPage: true, animations: 'disabled' });
    writeFileSync(join(SCREENSHOT_DIR, `${theme}-dark.png`), buf);
    dark[theme] = buf;
    expect(buf.equals(light), `${theme} dark screenshot equals its light one`).toBe(false);
  }

  for (let i = 0; i < THEMES.length; i++) {
    for (let j = i + 1; j < THEMES.length; j++) {
      const a = THEMES[i];
      const b = THEMES[j];
      expect(dark[a].equals(dark[b]), `${a}-dark and ${b}-dark screenshots are identical`).toBe(false);
    }
  }
});

test('tenant x dark: acme brand fill uses the acme dark override', async ({ page }) => {
  // acme over the default preset is compiled into one design system; its dark mode overrides the brand fill.
  const dsDir = join(HERE, '..', '..', '..', 'packages', 'tokens', 'dist', 'ds', 'acme--default');
  const { version } = JSON.parse(readFileSync(join(dsDir, 'current.json'), 'utf8')) as { version: string };
  const tokens = JSON.parse(readFileSync(join(dsDir, version, 'tokens.json'), 'utf8')) as Record<string, Record<string, string>>;
  const expected = tokens.dark['color.brand.background'];
  expect(expected).toBeTruthy();

  await selectTenant(page, 'acme');
  await selectMode(page, 'dark');

  await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'acme--default');
  const applied = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ds-color-brand-background').trim(),
  );
  expect(applied.toLowerCase()).toBe(expected.toLowerCase());
  expect((await primaryStyle(page)).background).toBe(hexToRgb(expected));

  // Token Inspector reports the same dark resolution.
  await page.getByTestId('nav-tokens').click();
  await expect(page.getByTestId('inspector-mode')).toHaveText('Dark');
  await expect(page.getByTestId('token-value-color.brand.background')).toHaveText(new RegExp(expected, 'i'));
});

test('token inspector shows contrast checks for the current mode', async ({ page }) => {
  await selectTheme(page, 'fluent2');
  await page.getByTestId('nav-tokens').click();
  await selectMode(page, 'light');
  await expect(page.getByTestId('inspector-mode')).toHaveText('Light');
  const rows = page.locator('[data-testid^="contrast-row-"]');
  expect(await rows.count()).toBeGreaterThan(0);
  const lightRatios = await page.locator('[data-testid^="contrast-ratio-"]').allTextContents();

  await selectMode(page, 'dark');
  await expect(page.getByTestId('inspector-mode')).toHaveText('Dark');
  const darkRatios = await page.locator('[data-testid^="contrast-ratio-"]').allTextContents();
  expect(darkRatios).not.toEqual(lightRatios);
  // Known vendor shortfall: Fluent 2 dark danger text on card is below 4.5:1, shown honestly.
  const danger = rows.filter({ hasText: 'color.status.danger.foreground' }).filter({ hasText: 'color.surface.card' });
  await expect(danger).toHaveAttribute('data-pass', 'false');
  await expect(danger).toContainText('Fail');
});
