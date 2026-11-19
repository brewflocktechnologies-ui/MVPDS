/**
 * Embed helpers (`@ds/engine/embed`): theme a shadow root on a third-party page.
 *
 * Host-page rules beat `:host` rules for normal declarations, and `all: initial`
 * does not reset custom properties. So the complete token set and the inherited
 * property resets are written on an inner `.ds-root` element inside the shadow
 * root, never on the host element (proposal 001 §3.2).
 *
 * Embeds run on pages we don't control, so token names and values are checked
 * here too (defence in depth behind the publish gate): only canonical names, and
 * values that cannot break out of their declaration.
 */
import { canonicalTokenNames, cssVarName, type CanonicalTokenMap } from '@ds/tokens';

export const EMBED_ROOT_CLASS = 'ds-root';

const KNOWN = new Set<string>(canonicalTokenNames);
/** Characters and functions that could end a declaration, open a rule, or fetch or read a resource. */
const UNSAFE_VALUE = /[;{}<>\\]|\/\*|url\(|src\(|attr\(|image\(|image-set\(|@import|expression\(/i;

/** Validated `--ds-*` declarations, in canonical order. Throws on anything unsafe. */
export function embedDeclarations(tokens: Partial<CanonicalTokenMap>): [string, string][] {
  return Object.entries(tokens).map(([name, value]) => {
    if (!KNOWN.has(name)) throw new Error(`[embed] not a canonical token: ${name}`);
    if (typeof value !== 'string' || UNSAFE_VALUE.test(value)) throw new Error(`[embed] unsafe value for ${name}`);
    return [cssVarName(name), value];
  });
}

/**
 * `all: initial` first: it resets every inherited (and non-inherited) property
 * a host page could leak in, including ones nobody thinks to list
 * (`-webkit-text-fill-color`, `writing-mode`, `visibility`, `hyphens`…). It
 * leaves custom properties, `direction` and `unicode-bidi` alone, so tokens
 * and `dir` keep working. Then the properties the embed needs are re-declared.
 */
const RESET_ALL: [string, string] = ['all', 'initial'];
const RESETS: [string, string][] = [
  ['display', 'block'],
  ['font', 'normal var(--ds-font-weight-regular) var(--ds-font-size-300) / var(--ds-line-height-300) var(--ds-font-family-base)'],
  ['color', 'var(--ds-color-foreground-1)'],
  ['cursor', 'auto'],
  ['visibility', 'visible'],
];

export function embedStyleText(tokens: Partial<CanonicalTokenMap>, colorScheme: 'light' | 'dark'): string {
  const declarations = [RESET_ALL, ...embedDeclarations(tokens), ...RESETS, ['color-scheme', colorScheme]];
  return `.${EMBED_ROOT_CLASS} { ${declarations.map(([k, v]) => `${k}: ${v}`).join('; ')}; }`;
}

const sheets = new WeakMap<ShadowRoot, CSSStyleSheet>();

/**
 * Applies tokens to a shadow root. Uses a constructable stylesheet when available
 * (also the only option on strict-CSP hosts: `style-src` blocks `<style>`
 * elements but not constructed sheets), else a `<style data-ds-embed>` element
 * for browsers without constructable stylesheets.
 * Calling it again replaces the token sheet (mode or system switch), and re-adopts
 * it if something else replaced `adoptedStyleSheets`.
 */
export function applyEmbedTokens(root: ShadowRoot, tokens: Partial<CanonicalTokenMap>, colorScheme: 'light' | 'dark'): void {
  const text = embedStyleText(tokens, colorScheme);
  if ('adoptedStyleSheets' in root && typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype) {
    const sheet = sheets.get(root) ?? new CSSStyleSheet();
    sheets.set(root, sheet);
    sheet.replaceSync(text);
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return;
  }
  let style = root.querySelector<HTMLStyleElement>('style[data-ds-embed]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-ds-embed', '');
    root.prepend(style);
  }
  style.textContent = text;
}
