/**
 * Tenants published on the platform appear in the lab, driven by the dev-server plugin
 * (@ds/platform-client). A stand-in platform (e2e/stub-platform.mjs) serves the same contract as the
 * dashboard; two lab dev servers read it (playwright.config.ts): one with every tenant, one scoped to GitHub.
 */
import { expect, test, type Page } from '@playwright/test';
import { CATALOG_TOKEN, LAB_PLATFORM_URL, LAB_TENANT_URL, STUB_URL } from './platform-env';

const STORAGE_KEY = 'mvpds';
/** The dev server reuses a loaded catalogue for 1.5 s (one fetch per page load): wait it out before a changed platform is read. */
const REUSE_WINDOW_MS = 1700;

const stub = (page: Page, path: string, data: unknown = {}) => page.request.post(`${STUB_URL}/__test/${path}`, { data });

/** '#RRGGBB' to 'rgb(r, g, b)' as getComputedStyle reports it. */
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

const primaryBackground = (page: Page) => page.getByTestId('primary-action').evaluate((el) => getComputedStyle(el).backgroundColor);
const platformOptions = async (page: Page) => (await page.locator('[data-testid^="tenant-option-"]').allTextContents()).filter((name) => name !== 'Platform');

test.describe('lab with every platform tenant', () => {
  test.use({ baseURL: LAB_PLATFORM_URL });
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ page }) => {
    await stub(page, 'reset');
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.goto('/');
    await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
    await page.reload();
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
  });

  test('lists the tenants published on the platform in the one Tenant picker, and renders the selected tenant\'s own design system', async ({ page }) => {
    const picker = page.getByRole('group', { name: 'Tenant' });
    await expect(picker.getByRole('button')).toHaveText(['Platform', 'Brewflock Tech', 'GitHub']);
    expect(await platformOptions(page)).toEqual(['Brewflock Tech', 'GitHub']);

    await page.getByTestId('mode-option-light').click();
    await page.getByTestId('tenant-option-github').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
    await expect(page.getByTestId('tenant-name')).toHaveText('GitHub');
    await expect(page.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#1F883D'));

    // Another tenant, and dark mode: the tokens are each tenant's own, in both modes.
    await page.getByTestId('tenant-option-brewflock').click();
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#8B5E3C'));
    await page.getByTestId('mode-option-dark').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#8B5E3C'));
  });

  test('the Theme selector exists only for a tenant with several systems: absent for Platform and Brewflock, two buttons for GitHub', async ({ page }) => {
    const theme = page.getByRole('group', { name: 'Theme' });
    await expect(theme).toHaveCount(0); // Platform
    await page.getByTestId('tenant-option-brewflock').click();
    await expect(page.getByTestId('tenant-name')).toHaveText('Brewflock Tech');
    await expect(theme).toHaveCount(0);
    await page.getByTestId('tenant-option-github').click();
    await expect(theme.getByRole('button')).toHaveText(['Default', 'High contrast']);
    await expect(page.getByTestId('theme-option-github')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('theme-option-github--high-contrast')).toHaveAttribute('aria-pressed', 'false');
    // The same list in Settings.
    await page.getByTestId('nav-settings').click();
    await expect(page.getByTestId('settings-theme-github')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('settings-theme-github--high-contrast')).toBeVisible();
  });

  test("switching the Theme changes the rendered system and brand colour in both modes, keeps the tenant, and survives a refresh", async ({ page }) => {
    await page.getByTestId('mode-option-light').click();
    await page.getByTestId('tenant-option-github').click();
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#1F883D'));

    await page.getByTestId('theme-option-github--high-contrast').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github--high-contrast');
    await expect(page.getByTestId('tenant-name')).toHaveText('GitHub');
    await expect(page.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('theme-option-github--high-contrast')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#0B4A1F'));
    await page.getByTestId('mode-option-dark').click();
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#0B4A1F'));

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github--high-contrast');
    await expect(page.getByTestId('theme-option-github--high-contrast')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('nav-tokens').click();
    await expect(page.getByTestId('inspector-system')).toContainText('github--high-contrast');

    await page.getByTestId('theme-option-github').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
  });

  test("selecting a different tenant (or the same one again) selects that tenant's default system, not a remembered variant", async ({ page }) => {
    await page.getByTestId('tenant-option-github').click();
    await page.getByTestId('theme-option-github--high-contrast').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github--high-contrast');
    await page.getByTestId('tenant-option-brewflock').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'brewflock');
    await expect(page.getByRole('group', { name: 'Theme' })).toHaveCount(0);
    await page.getByTestId('tenant-option-github').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
    await expect(page.getByTestId('theme-option-github')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a stored variant that no longer exists falls back to Default, and the Theme selector goes with it', async ({ page }) => {
    await page.getByTestId('tenant-option-github').click();
    await page.getByTestId('theme-option-github--high-contrast').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github--high-contrast');

    // The tenant now has one system only: the stored variant is gone.
    await stub(page, 'tenants', { id: 'github', name: 'GitHub', brand: '#1F883D' });
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
    await expect(page.getByTestId('tenant-name')).toHaveText('Platform');
    await page.getByTestId('tenant-option-github').click();
    await expect(page.getByRole('group', { name: 'Theme' })).toHaveCount(0);

    // A made-up variant of a tenant that still has several systems falls back the same way.
    await stub(page, 'reset');
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.evaluate(([key, system]) => window.localStorage.setItem(key, JSON.stringify({ system, mode: 'light' })), [STORAGE_KEY, 'github--ghost']);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
  });

  test('a tenant published after the lab started appears on the next browser refresh, with no restart', async ({ page }) => {
    expect(await platformOptions(page)).toEqual(['Brewflock Tech', 'GitHub']);
    await stub(page, 'tenants', { id: 'newco', name: 'New Co', brand: '#7C3AED' });
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.reload();

    await expect.poll(() => platformOptions(page)).toEqual(['Brewflock Tech', 'GitHub', 'New Co']);
    await page.getByTestId('mode-option-light').click();
    await page.getByTestId('tenant-option-newco').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'newco');
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#7C3AED'));
  });

  test('keeps the selected tenant across a refresh, and falls back to Default for one that no longer exists', async ({ page }) => {
    await page.getByTestId('tenant-option-github').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');

    // A tenant that is gone, and a system of the removed built-in presets, both fall back to Default.
    for (const gone of ['ghost', 'material3', 'acme--fluent2']) {
      await page.evaluate(([key, system]) => window.localStorage.setItem(key, JSON.stringify({ system, mode: 'light' })), [STORAGE_KEY, gone]);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
      await expect(page.getByTestId('tenant-name')).toHaveText('Platform');
    }
  });

  test('says so when the platform rejects the token or is down, and keeps the last tenants that loaded', async ({ page }) => {
    expect(await platformOptions(page)).toEqual(['Brewflock Tech', 'GitHub']); // a good load first

    await stub(page, 'mode', { mode: 'badtoken' });
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.reload();
    await expect(page.getByTestId('catalog-notice')).toContainText('the platform rejected DS_CATALOG_TOKEN');
    await expect(page.getByTestId('catalog-notice')).toContainText('Showing the last tenants that loaded.');
    expect(await platformOptions(page)).toEqual(['Brewflock Tech', 'GitHub']);

    await stub(page, 'mode', { mode: 'down' });
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.reload();
    await expect(page.getByTestId('catalog-notice')).toContainText('Platform tenants are unavailable: HTTP 503');
    // The built-in systems keep working, and the token is never shown.
    await page.getByTestId('tenant-option-platform').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'default');
    expect(await page.locator('body').innerText()).not.toContain(CATALOG_TOKEN);

    await stub(page, 'mode', { mode: 'ok' });
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.reload();
    await expect(page.getByTestId('catalog-notice')).toHaveCount(0);
  });

  test('never exposes the catalogue token or the catalogue endpoint to the browser', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => requested.push(request.url()));
    await page.reload();
    await expect(page.getByTestId('tenant-option-github')).toBeVisible();
    // The page talks to its own dev server only: no request to the platform's catalogue or /ds from the browser.
    expect(requested.filter((url) => url.startsWith(STUB_URL))).toEqual([]);
    const html = await page.content();
    expect(html).not.toContain(CATALOG_TOKEN);
    const virtualModule = await (await page.request.get(`${LAB_PLATFORM_URL}/@id/__x00__virtual:ds-platform-catalog`)).text();
    expect(virtualModule).not.toContain(CATALOG_TOKEN);
  });
});

test.describe('lab scoped to one tenant (DS_SCOPE=tenant DS_TENANT=github)', () => {
  test.use({ baseURL: LAB_TENANT_URL });

  test('offers only that tenant, selected by default, even over an earlier stored selection', async ({ page }) => {
    await stub(page, 'reset');
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.goto('/');
    await page.evaluate((key) => window.localStorage.setItem(key, JSON.stringify({ system: 'default', mode: 'light' })), STORAGE_KEY);
    await page.reload();

    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    expect(await platformOptions(page)).toEqual(['GitHub']);
    // The one Tenant picker holds only that tenant (no Platform).
    await expect(page.getByRole('group', { name: 'Tenant' }).getByRole('button')).toHaveText(['GitHub']);
    await expect(page.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github');
    await expect(page.getByTestId('tenant-name')).toHaveText('GitHub');
    // Light, dark and system stay available, and work.
    await page.getByTestId('mode-option-dark').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-mode', 'dark');
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#1F883D'));
  });

  test('shows the Theme selector with both of the tenant\'s systems, and switching works', async ({ page }) => {
    await stub(page, 'reset');
    await page.waitForTimeout(REUSE_WINDOW_MS);
    await page.goto('/');
    await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
    await page.reload();

    await expect(page.getByRole('group', { name: 'Tenant' }).getByRole('button')).toHaveText(['GitHub']);
    await expect(page.getByRole('group', { name: 'Theme' }).getByRole('button')).toHaveText(['Default', 'High contrast']);
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github'); // the tenant's default system
    await page.getByTestId('mode-option-light').click();
    await page.getByTestId('theme-option-github--high-contrast').click();
    await expect(page.locator('html')).toHaveAttribute('data-ds-system', 'github--high-contrast');
    await expect.poll(() => primaryBackground(page)).toBe(rgb('#0B4A1F'));
    await expect(page.getByTestId('tenant-name')).toHaveText('GitHub');
  });
});
