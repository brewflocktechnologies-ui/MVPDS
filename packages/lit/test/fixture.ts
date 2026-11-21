/** Test helpers: mount markup into the document, wait for Lit, clean up after each test. */
import { afterEach, beforeAll } from 'vitest';
import { commands } from '@vitest/browser/context';
import type { LitElement } from 'lit';
import { applyTokens } from '@ds/engine';
import { findSystem } from '@ds/tokens/catalog';
import type { ColorMode, DesignSystem } from '@ds/tokens';

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    emulateMedia(media: { reducedMotion?: 'reduce' | 'no-preference'; colorScheme?: 'light' | 'dark' }): Promise<void>;
  }
}

const mounted: HTMLElement[] = [];

// Components drop their transitions under reduced motion, so computed styles are final values.
beforeAll(() => commands.emulateMedia({ reducedMotion: 'reduce' }));

afterEach(() => {
  for (const el of mounted.splice(0)) el.remove();
});

/** Mounts markup in a fresh container themed with a built-in design system (inline tokens). */
export async function mount<T extends Element = HTMLElement>(
  markup: string,
  { system = 'default', mode = 'light' as ColorMode, dir }: { system?: string; mode?: ColorMode; dir?: 'ltr' | 'rtl' } = {},
): Promise<T> {
  const container = document.createElement('div');
  applyTokens(container, systemTokens(system, mode));
  if (dir) container.dir = dir;
  container.innerHTML = markup;
  document.body.append(container);
  mounted.push(container);
  await settle(container);
  return container.firstElementChild as T;
}

/** A synthetic second design system: Default with a different brand, radius and font stack (tests need two distinct systems). */
export const altSystem: DesignSystem = (() => {
  const base = findSystem('default')!;
  const tweak = (tokens: DesignSystem['tokens'][ColorMode], brand: string) => ({ ...tokens, 'color.brand.background': brand, 'radius.control': '2px' });
  return {
    ...base,
    manifest: { ...base.manifest, id: 'alt', label: 'Alt' },
    tokens: { light: tweak(base.tokens.light, '#B45309'), dark: tweak(base.tokens.dark, '#FBBF24') },
  };
})();

export function systemTokens(id: string, mode: ColorMode) {
  const system = id === altSystem.manifest.id ? altSystem : findSystem(id);
  if (!system) throw new Error(`unknown system ${id}`);
  return system.tokens[mode];
}

/** Waits until every Lit element in the subtree (including nested shadow roots) has rendered. */
export async function settle(root: ParentNode): Promise<void> {
  let seen = -1;
  for (let pass = 0; pass < 10; pass++) {
    const elements = [...deepElements(root)].filter((el): el is LitElement => 'updateComplete' in el);
    const results = await Promise.all(elements.map((el) => el.updateComplete));
    if (results.every(Boolean) && elements.length === seen) return;
    seen = elements.length;
  }
}

function* deepElements(root: ParentNode): Generator<Element> {
  for (const el of root.querySelectorAll('*')) {
    yield el;
    if (el.shadowRoot) yield* deepElements(el.shadowRoot);
  }
}

/** `#rrggbb` → `rgb(r, g, b)`, the computed-style form. */
export function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** The inner element with `part="<name>"` in an element's shadow root. */
export function part<T extends Element = HTMLElement>(host: Element, name: string): T {
  const el = host.shadowRoot?.querySelector<T & Element>(`[part~="${name}"]`);
  if (!el) throw new Error(`<${host.localName}> has no part "${name}"`);
  return el;
}
