/**
 * Design System Studio, end to end on `next start` with a temp store (see
 * playwright.config.ts). Each test onboards its own tenant host from the
 * platform host's Studio, so the tests do not depend on each other.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { E2E_PORT, E2E_STORE_ROOT } from '../playwright.config';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures');
const host = (id: string) => `http://${id}.localhost:${E2E_PORT}`;

test.describe.configure({ timeout: 90_000 });
test.use({ colorScheme: 'light' });

/** Resolved tokens of a published version, straight from the e2e store. */
function tokensOf(id: string, version: string) {
  return JSON.parse(readFileSync(join(E2E_STORE_ROOT, id, version, 'tokens.json'), 'utf8')) as Record<'light' | 'dark', Record<string, string>>;
}

/** '#RRGGBB' to 'rgb(r, g, b)' as getComputedStyle reports it. */
function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

const background = (page: Page, testId: string) => page.getByTestId(testId).first().evaluate((el) => getComputedStyle(el).backgroundColor);

/** Registers `<id>.localhost` from the platform host's Studio. */
async function onboard(page: Page, id: string, name: string) {
  await page.goto('/studio');
  const form = page.getByRole('form', { name: 'Add a tenant' });
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Id').fill(id);
  await form.getByLabel('Host').fill(`${id}.localhost`);
  await form.getByRole('button', { name: 'Add tenant' }).click();
  await expect(form.getByRole('status')).toHaveText(`${name} is registered on ${id}.localhost. Open its Studio there to build its design system.`);
  await expect(page.getByTestId('tenant-list')).toContainText(`${id}.localhost`);
}

async function submit(page: Page, formName: string, button: string, status: string | RegExp) {
  const form = page.getByRole('form', { name: formName });
  await form.getByRole('button', { name: button }).click();
  await expect(form.getByRole('status')).toHaveText(status);
}

async function publish(page: Page, version: string) {
  await page.getByTestId('publish').click();
  await expect(page.getByRole('form', { name: 'Publish' }).getByRole('status')).toHaveText(new RegExp(`^Published ${version.replace(/\./g, '\\.')}\\.`));
}

/** The tenant's overview renders `version`: its tokens.css link, and the brand fill on the primary action. */
async function expectRendered(page: Page, id: string, version: string) {
  await page.goto(`${host(id)}/`);
  await expect(page.locator('html')).toHaveAttribute('data-ds-system', id);
  await expect(page.locator(`link[rel=stylesheet][href="/ds/${id}/${version}/tokens.css"]`)).toHaveCount(1);
  expect(await background(page, 'primary-action')).toBe(rgb(tokensOf(id, version).light['color.brand.background']));
}

test('(1) onboard a tenant from brand basics: live preview, publish, the host renders the new brand', async ({ page }) => {
  await onboard(page, 'initech', 'Initech');
  await page.goto(`${host('initech')}/studio`);
  await expect(page.getByTestId('no-draft')).toBeVisible();

  // Live preview: every change recompiles without saving.
  const wizard = page.getByRole('form', { name: 'Brand basics' });
  const preview = page.getByTestId('seed-preview').getByTestId('preview-light');
  await expect(preview.getByTestId('preview-react-primary')).toBeVisible();
  const before = await background(page, 'preview-react-primary');
  await wizard.locator('input[name=primary]').fill('#0f766e');
  await wizard.getByLabel('Corner style').selectOption('pill');
  await wizard.getByLabel('Density').selectOption('comfortable');
  await expect.poll(() => preview.getByTestId('preview-react-primary').evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('9999px');
  const fill = await preview.getByTestId('preview-react-primary').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fill).not.toBe(before);
  // Lit renders from the same scoped tokens (custom properties inherit into its shadow root).
  await expect.poll(() => preview.locator('ds-button[variant=primary] button').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(fill);
  // Light and dark are both previewed, each in its own mode.
  await expect(page.getByTestId('seed-preview').getByTestId('preview-dark').locator('.ds-root')).toHaveAttribute('data-ds-mode', 'dark');

  await wizard.getByRole('button', { name: 'Use these basics' }).click();
  await expect(wizard.getByRole('status')).toHaveText('Draft generated from your brand basics.');
  await expect(page.getByTestId('gate-status')).toHaveText('The draft passes the publish gate.');
  await expect(page.getByTestId('draft-preview').getByTestId('preview-light').getByTestId('preview-react-primary')).toBeVisible();
  await publish(page, '1.0.0');
  await expect(page.getByTestId('version-1.0.0')).toContainText('Current');

  await expectRendered(page, 'initech', '1.0.0');
  // The draft preview showed exactly what is now published.
  expect(await background(page, 'primary-action')).toBe(fill);
  await expect(page.getByTestId('tenant-name')).toHaveText('Initech');
});

test('(2) onboard from a Figma-style DTCG export: light + dark with aliases; map the unmapped tokens, publish', async ({ page }) => {
  await onboard(page, 'hooli', 'Hooli');
  await page.goto(`${host('hooli')}/studio`);
  const form = page.getByRole('form', { name: 'Import DTCG tokens' });
  await form.getByLabel('Light tokens (.json)').setInputFiles(join(FIXTURES, 'figma-light.tokens.json'));
  await form.getByLabel('Dark tokens (.json)').setInputFiles(join(FIXTURES, 'figma-dark.tokens.json'));
  await submit(page, 'Import DTCG tokens', 'Import tokens', /^DTCG tokens imported/);

  await page.getByTestId('map-brand.text-link').selectOption('color.brand.foreground');
  await page.getByTestId('map-brand.outline').selectOption('color.brand.stroke');
  await page.getByTestId('map-shape.button-radius').selectOption('radius.control');
  await submit(page, 'Map source tokens', 'Save mapping', 'Mapping saved.');
  // The choices are kept; primitives stay unmapped on purpose.
  await expect(page.getByTestId('map-brand.outline')).toHaveValue('color.brand.stroke');
  await expect(page.getByTestId('map-primitive.indigo.600')).toHaveValue('');
  await expect(page.getByTestId('diagnostics-danger')).toHaveCount(0);
  await expect(page.getByTestId('gate-status')).toHaveText('The draft passes the publish gate.');

  await publish(page, '1.0.0');
  await expectRendered(page, 'hooli', '1.0.0');
  const tokens = tokensOf('hooli', '1.0.0');
  expect(tokens.light['color.brand.background']).toBe('#4F46E5');
  expect(tokens.dark['color.foreground.on-brand']).toBe('#1E1B4B');
  expect(await page.getByTestId('primary-action').evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('6px');
});

test('(3) a shadcn import that fails the gate: publish is blocked, apply all fixes, then publish succeeds', async ({ page }) => {
  await onboard(page, 'umbrella', 'Umbrella');
  await page.goto(`${host('umbrella')}/studio`);
  const form = page.getByRole('form', { name: 'Import a shadcn theme' });
  await form.getByLabel('Theme CSS').fill(readFileSync(join(FIXTURES, 'shadcn-low-contrast.css'), 'utf8'));
  await submit(page, 'Import a shadcn theme', 'Import theme', /^shadcn theme imported/);

  await expect(page.getByTestId('gate-status')).toHaveText('The draft does not pass the publish gate yet.');
  await expect(page.getByTestId('contrast-failure').first()).toContainText(':1 (needs');
  await expect(page.getByTestId('publish')).toBeDisabled();
  await expect(page.locator('#publish-blocked')).toContainText('Publishing is blocked');

  await page.getByRole('button', { name: 'Apply all fixes' }).click();
  await expect(page.getByTestId('gate-status')).toHaveText('The draft passes the publish gate.');
  await expect(page.getByTestId('contrast-failure')).toHaveCount(0);
  await expect(page.getByTestId('publish')).toBeEnabled();
  await publish(page, '1.0.0');
  await expectRendered(page, 'umbrella', '1.0.0');
});

test('(4) rollback moves the pointer and the pages render the previous version', async ({ page }) => {
  await onboard(page, 'stark', 'Stark');
  const studio = `${host('stark')}/studio`;
  for (const [brand, version] of [
    ['#b91c1c', '1.0.0'],
    ['#1d4ed8', '1.1.0'],
  ] as const) {
    await page.goto(studio);
    const form = page.getByRole('form', { name: 'Start from a template' });
    await form.getByLabel('Replace the brand colour').check();
    await form.locator('input[name=brand]').fill(brand);
    await submit(page, 'Start from a template', 'Use template', 'Draft created from the template.');
    await publish(page, version);
  }
  await expectRendered(page, 'stark', '1.1.0');
  expect(await background(page, 'primary-action')).toBe(rgb('#1D4ED8'));

  await page.goto(studio);
  await page.getByTestId('make-current-1.0.0').click();
  await expect(page.getByTestId('version-1.0.0')).toContainText('Current');
  await expect(page.getByTestId('version-1.1.0')).toContainText('Make 1.1.0 current');
  await expectRendered(page, 'stark', '1.0.0');
  expect(await background(page, 'primary-action')).toBe(rgb('#B91C1C'));
  // The CDN pointer is not per host (Node's resolver has no *.localhost, so ask the default host).
  expect(await (await page.request.get('/ds/stark/current.json')).json()).toEqual({ version: '1.0.0' });
});

test('(5) a font upload requires the licence attestation, and the pages use the namespaced family', async ({ page }) => {
  await onboard(page, 'wayne', 'Wayne');
  await page.goto(`${host('wayne')}/studio`);
  await submit(page, 'Brand basics', 'Use these basics', 'Draft generated from your brand basics.');

  // A minimal WOFF2 header: the wOF2 signature and a matching length field.
  const bytes = Buffer.alloc(64);
  bytes.write('wOF2', 0, 'latin1');
  bytes.writeUInt32BE(64, 8);
  const form = page.getByRole('form', { name: 'Upload a font' });
  await form.getByLabel('Font name').fill('Brand Sans');
  await form.getByLabel('Font file (.woff2, max 2 MB)').setInputFiles({ name: 'brand-sans.woff2', mimeType: 'font/woff2', buffer: bytes });
  await form.getByRole('button', { name: 'Upload font' }).click();
  await expect(form.getByRole('status')).toHaveText('Check the highlighted fields.');
  await expect(form).toContainText('Confirm that your licence allows embedding this font on the web.');
  await expect(page.getByTestId('draft-font')).toHaveCount(0);

  await form.getByLabel('Font file (.woff2, max 2 MB)').setInputFiles({ name: 'brand-sans.woff2', mimeType: 'font/woff2', buffer: bytes });
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Upload font' }).click();
  await expect(form.getByRole('status')).toHaveText("Brand Sans is the draft's base font.");
  await expect(page.getByTestId('draft-font')).toContainText('ds-wayne-brand-sans');
  await publish(page, '1.0.0');

  await page.goto(`${host('wayne')}/`);
  const face = page.getByTestId('tenant-font-face');
  await expect(face).toHaveCount(1);
  const css = (await face.textContent())!;
  expect(css).toContain('font-family:"ds-wayne-brand-sans"');
  expect(css).toContain('font-display:swap');
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?ds-wayne-brand-sans"?, system-ui/);

  const url = /url\("([^"]+)"\)/.exec(css)![1];
  expect(url).toMatch(/^\/fonts\/wayne\/[0-9a-f]{64}\.woff2$/);
  const font = await page.request.get(url);
  expect(font.status()).toBe(200);
  expect(font.headers()['content-type']).toBe('font/woff2');
  expect(font.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(Buffer.from(await font.body())).toEqual(bytes);
  for (const bad of ['/fonts/wayne/..%2F..%2Fds%2Fdefault%2Fcurrent.json', '/fonts/WAYNE/x.woff2', `/fonts/wayne/${'0'.repeat(64)}.woff2`, '/fonts/wayne/brand.ttf']) {
    expect((await page.request.get(bad)).status(), bad).toBe(404);
  }
});

test.describe('(6) accessibility (axe, WCAG 2.1 A/AA)', () => {
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
  const previews = ['[data-testid=draft-preview]', '[data-testid=seed-preview]'];

  /** The page, then the previews: those render the draft's own colours, which may fail on purpose. */
  async function scan(page: Page) {
    await page.waitForFunction(() => customElements.get('ds-button') !== undefined);
    const builder = new AxeBuilder({ page }).withTags(tags);
    for (const selector of previews) builder.exclude(selector);
    expect((await builder.analyze()).violations).toEqual([]);
    for (const selector of previews) {
      if ((await page.locator(selector).count()) === 0) continue;
      const preview = await new AxeBuilder({ page }).withTags(tags).include(selector).disableRules(['color-contrast']).analyze();
      expect(preview.violations).toEqual([]);
    }
  }

  test('the platform Studio (tenants, start forms, live preview)', async ({ page }) => {
    await page.goto('/studio');
    await expect(page.getByTestId('seed-preview')).toBeVisible();
    await scan(page);
  });

  test('a tenant Studio with a failing draft, the mapping table and versions', async ({ page }) => {
    await onboard(page, 'oscorp', 'Oscorp');
    await page.goto(`${host('oscorp')}/studio`);
    const form = page.getByRole('form', { name: 'Import a shadcn theme' });
    await form.getByLabel('Theme CSS').fill(readFileSync(join(FIXTURES, 'shadcn-low-contrast.css'), 'utf8'));
    await submit(page, 'Import a shadcn theme', 'Import theme', /^shadcn theme imported/);
    await expect(page.getByTestId('contrast-failure').first()).toBeVisible();
    await scan(page);

    await page.getByRole('button', { name: 'Apply all fixes' }).click();
    await expect(page.getByTestId('publish')).toBeEnabled();
    await publish(page, '1.0.0');
    const dtcg = page.getByRole('form', { name: 'Import DTCG tokens' });
    await dtcg.getByLabel('Light tokens (.json)').setInputFiles(join(FIXTURES, 'figma-light.tokens.json'));
    await submit(page, 'Import DTCG tokens', 'Import tokens', /^DTCG tokens imported/);
    await expect(page.getByRole('form', { name: 'Map source tokens' })).toBeVisible();
    await expect(page.getByTestId('versions')).toBeVisible();
    await scan(page);
  });
});
