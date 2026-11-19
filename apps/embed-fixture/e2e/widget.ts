/** Page helpers for the chat embed: locating the widget, its panel, and their styles. */
import { expect, type Frame, type Locator, type Page } from '@playwright/test';
import { canonicalTokenNames, cssVarName } from '@ds/tokens/canonical';

export type Registry = 'native' | 'polyfill';

export const CANONICAL_VARS = canonicalTokenNames.map(cssVarName);
export const PANEL_PATH = '/embed/v1/panel.html';

/** Forces the polyfill path by hiding the native scoped-registry API before any script runs. */
export async function useRegistry(page: Page, registry: Registry): Promise<void> {
  if (registry === 'polyfill') {
    await page.addInitScript(() => {
      delete (CustomElementRegistry.prototype as { initialize?: unknown }).initialize;
    });
  }
}

export const launcherButton = (page: Page): Locator => page.getByRole('button', { name: 'Chat' });
export const dock = (page: Page): Locator => page.locator('ds-chat-widget-v1 .dock');
export const panelElement = (page: Page): Locator => page.locator('ds-chat-widget-v1 iframe');
export const panelContent = (page: Page) => page.frameLocator('ds-chat-widget-v1 iframe');

/** Loads a host page and waits for the launcher; checks which registry implementation is active. */
export async function openHost(page: Page, path: string, registry: Registry): Promise<Locator> {
  await page.goto(path);
  const launcher = launcherButton(page);
  await expect(launcher).toBeVisible();
  expect(await page.evaluate(() => 'CustomElementRegistryPolyfill' in window)).toBe(registry === 'polyfill');
  return launcher;
}

export async function panelFrame(page: Page): Promise<Frame> {
  await expect.poll(() => page.frames().some((f) => f.url().includes(PANEL_PATH))).toBe(true);
  return page.frames().find((f) => f.url().includes(PANEL_PATH))!;
}

/** Opens the panel with a click and waits until it is shown and has its session token. */
export async function openPanel(page: Page): Promise<Frame> {
  await launcherButton(page).click();
  await expect(panelElement(page)).toBeVisible();
  await expect(panelContent(page).locator('ds-chat-composer')).not.toHaveAttribute('disabled');
  return panelFrame(page);
}

export const screenshotOptions = { animations: 'disabled', caret: 'hide' } as const;

/** Resolved `--ds-*` values on the widget's `.ds-root`. */
export function launcherTokens(page: Page): Promise<Record<string, string>> {
  return page.evaluate((vars) => {
    const root = document.querySelector('ds-chat-widget-v1')!.shadowRoot!.querySelector('.ds-root')!;
    const style = getComputedStyle(root);
    return Object.fromEntries(vars.map((v) => [v, style.getPropertyValue(v).trim()]));
  }, CANONICAL_VARS);
}

/** Resolved `--ds-*` values on the panel document. */
export function panelTokens(frame: Frame): Promise<Record<string, string>> {
  return frame.evaluate((vars) => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(vars.map((v) => [v, style.getPropertyValue(v).trim()]));
  }, CANONICAL_VARS);
}

/** Key computed styles of the in-page widget: inherited resets, the launcher control and its icon, and layout. */
export function widgetStyles(page: Page) {
  return page.evaluate(() => {
    const pick = (el: Element, props: string[]) => {
      const style = getComputedStyle(el);
      return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
    };
    const widget = document.querySelector('ds-chat-widget-v1')!;
    const root = widget.shadowRoot!.querySelector('.ds-root')!;
    const launcher = root.querySelector('.launcher')!;
    const iconButton = launcher.shadowRoot!.querySelector('.launcher')!;
    const control = iconButton.shadowRoot!.querySelector('[part~="control"]')!;
    const icon = iconButton.querySelector('svg')!;
    const rect = root.querySelector('.dock')!.getBoundingClientRect();
    return {
      root: pick(root, ['color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'word-spacing', 'text-transform', 'text-indent', 'text-shadow', 'white-space', 'direction', 'color-scheme']),
      control: pick(control, ['background-color', 'color', 'border-radius', 'border-top-width', 'border-top-style', 'width', 'height', 'box-sizing', 'box-shadow', 'filter', 'transition-duration', 'font-family', 'cursor']),
      icon: pick(icon, ['width', 'height', 'fill', 'transform']),
      dock: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    };
  });
}
