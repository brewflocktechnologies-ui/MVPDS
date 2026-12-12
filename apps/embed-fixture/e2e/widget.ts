/** Page helpers for the chat embed: locating the widget, its panel, and their styles. */
import { readFileSync } from 'node:fs';
import { expect, type Frame, type Locator, type Page } from '@playwright/test';
import { GENERATED_ROOT } from '../font-system';
import { canonicalTokenNames, cssVarName, type CanonicalTokenMap, type ColorMode } from '@ds/tokens/canonical';

/** `native`: scoped custom element registries. `fallback`: the API hidden, as in pre-2026 browsers. */
export type Registry = 'native' | 'fallback';

export const SYSTEM = 'acme';
export const CANONICAL_VARS = canonicalTokenNames.map(cssVarName);
export const PANEL_PATH = '/embed/v1/panel.html';
export { CDN_ORIGIN as CDN } from '../ports';

/** The published tokens the fixture pages use, read from the fixture CDN's files (`generated/ds`). */
export function publishedTokens(mode: ColorMode): CanonicalTokenMap {
  const dir = `${GENERATED_ROOT}ds/${SYSTEM}/`;
  const { version } = JSON.parse(readFileSync(`${dir}current.json`, 'utf8')) as { version: string };
  return (JSON.parse(readFileSync(`${dir}${version}/tokens.json`, 'utf8')) as Record<ColorMode, CanonicalTokenMap>)[mode];
}

/** `#rrggbb` → `rgb(r, g, b)`, the computed-style form. */
export function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Hides the native scoped-registry API before any script runs, like a browser without it. */
export async function useRegistry(page: Page, registry: Registry): Promise<void> {
  if (registry === 'fallback') {
    await page.addInitScript(() => {
      delete (CustomElementRegistry.prototype as { initialize?: unknown }).initialize;
    });
  }
}

export const launcherButton = (page: Page): Locator => page.getByRole('button', { name: 'Chat' });
export const launcherElement = (page: Page): Locator => page.locator('ds-chat-widget-v1 .dock > .launcher');
export const panelElement = (page: Page): Locator => page.locator('ds-chat-widget-v1 .dock > .panel');
export const panelContent = (page: Page) => page.frameLocator('ds-chat-widget-v1 iframe');
export const widgets = (page: Page): Locator => page.locator('ds-chat-widget-v1');

/** Loads a host page and waits for the launcher; checks which registry path is active and that nothing was polyfilled. */
export async function openHost(page: Page, path: string, registry: Registry = 'native'): Promise<Locator> {
  await page.goto(path);
  const launcher = launcherButton(page);
  await expect(launcher).toBeVisible();
  const state = await page.evaluate(() => {
    const iconButton = document.querySelector('ds-chat-widget-v1')!.shadowRoot!.querySelector('.launcher')!.shadowRoot!.querySelector('.launcher')!;
    return {
      native: (() => {
        if (!('initialize' in CustomElementRegistry.prototype)) return false;
        try {
          new CustomElementRegistry();
          return true;
        } catch {
          return false; // exposed but not constructible (WebKit in Playwright 1.65)
        }
      })(),
      polyfilled: 'CustomElementRegistryPolyfill' in window,
      internalTag: iconButton.localName,
    };
  });
  expect(state.polyfilled).toBe(false);
  if (registry === 'fallback') expect(state.native).toBe(false);
  expect(state.internalTag).toMatch(state.native ? /^ds-icon-button$/ : /^ds-icon-button-[a-z0-9]{8}$/);
  return launcher;
}

export async function panelFrame(page: Page): Promise<Frame> {
  await expect.poll(() => page.frames().some((f) => f.url().includes(PANEL_PATH))).toBe(true);
  return page.frames().find((f) => f.url().includes(PANEL_PATH))!;
}

/** The welcome screen's main action, which starts the conversation. */
export const startButton = (page: Page): Locator => panelContent(page).getByRole('button', { name: 'Send us a message' });

/** Opens the panel with a click, starts the conversation from the welcome screen, and waits for the session token. */
export async function openPanel(page: Page): Promise<Frame> {
  await launcherButton(page).click();
  await expect(panelElement(page)).toBeVisible();
  await startButton(page).click();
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

/** Key computed styles of the in-page widget: the root resets, the launcher control and its icon, and layout. */
export function widgetStyles(page: Page) {
  return page.evaluate(() => {
    const pick = (el: Element, props: string[]) => {
      const style = getComputedStyle(el);
      return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
    };
    const widget = document.querySelector('ds-chat-widget-v1')!;
    const root = widget.shadowRoot!.querySelector('.ds-root')!;
    const launcher = root.querySelector('.dock > .launcher')!;
    const iconButton = launcher.shadowRoot!.querySelector('.launcher')!;
    const control = iconButton.shadowRoot!.querySelector('[part~="control"]')!;
    const icon = iconButton.querySelector('svg')!;
    const rect = launcher.getBoundingClientRect();
    return {
      root: pick(root, [
        'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'word-spacing',
        'text-transform', 'text-indent', 'text-shadow', 'white-space', 'direction', 'color-scheme', '-webkit-text-fill-color',
        'font-feature-settings', 'font-variation-settings', '-webkit-font-smoothing', 'text-rendering', 'hyphens', 'word-break',
        'overflow-wrap', 'cursor', 'visibility', 'writing-mode', 'caret-color',
      ]),
      control: pick(control, ['background-color', 'background-image', 'color', 'border-radius', 'border-top-width', 'border-top-style', 'width', 'height', 'box-sizing', 'box-shadow', 'filter', 'transition-duration', 'font-family', 'cursor', 'visibility', 'writing-mode']),
      icon: pick(icon, ['width', 'height', 'fill', 'transform']),
      launcher: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    };
  });
}
