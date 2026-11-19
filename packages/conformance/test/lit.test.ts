/**
 * Lit and embed style rules (proposal 001 §3.2, §3.4), over `@ds/lit` and
 * `@ds/embed`: every stylesheet (`css` tagged templates and `.css` files)
 * takes sizes from tokens and uses logical properties only (so `dir="rtl"`
 * mirrors layout), and no code writes styles outside those stylesheets
 * (inline styles break the cascade guarantees and strict-CSP hosts).
 */
import { describe, expect, it } from 'vitest';
import { componentLibraries } from '../src/libraries';
import { abs, isTest, libraryRoot, read, rel, stripComments, walk } from './scan';

const lit = componentLibraries.find((lib) => lib.packageName === '@ds/lit');
const roots = lit ? [libraryRoot(lit), abs('packages/embed/src')] : [];

const CSS_TEMPLATE = /\bcss`([^`]*)`/g;
/** Absolute and font-relative lengths; sizes come from tokens. */
const LENGTH_LITERAL = /(?<![\w-])\d*\.?\d+(?:px|rem|em|vh|vw|vmin|vmax|pt|pc|cm|mm|in)\b/i;
/** Physical box properties: sides, corners and physical sizes. */
const PHYSICAL_PROPERTY =
  /(?:^|[\s;{])((?:margin|padding|inset|scroll-margin|scroll-padding)-(?:left|right|top|bottom)|border-(?:left|right|top|bottom)(?:-(?:color|style|width))?|border-(?:top|bottom)-(?:left|right)-radius|left|right|top|bottom|(?:min-|max-)?(?:width|height))\s*:/i;
const PHYSICAL_VALUE = /(?:^|[\s;{])(?:float|clear|text-align|resize)\s*:\s*(?:left|right|horizontal|vertical)\b/i;
/** Box shorthands whose values name sides: margin/padding with 3–4 values, inset with 2+. */
const BOX_SHORTHAND = /(?:^|[\s;{])(margin|padding|inset|scroll-margin|scroll-padding)\s*:\s*([^;{}]+)/gi;
/** Style writes outside stylesheets. Token sheets are applied only by `@ds/engine/embed`. */
const STYLE_WRITE = /\bstyle\s*=|\.style\s*(?:\.\s*[\w$]+\s*|\[[^\]]+\]\s*)?=(?!=)|\.style\s*\.\s*(?:setProperty|cssText)\b|setAttribute\(\s*['"`]style['"`]|\bstyleMap\b|\bunsafeCSS\b|\breplaceSync\b|\breplace\(\s*css/;

/** Top-level whitespace-separated values (`calc(a * b)` counts as one). */
function valueCount(value: string): number {
  let depth = 0;
  let count = 0;
  let inValue = false;
  for (const ch of value.trim().replace(/!important$/i, '').trim()) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    const space = /\s/.test(ch) && depth === 0;
    if (!space && !inValue) count += 1;
    inValue = !space;
  }
  return count;
}

function isAsymmetricShorthand(css: string): boolean {
  return [...css.matchAll(BOX_SHORTHAND)].some(([, prop, value]) => valueCount(value) >= (prop.toLowerCase() === 'inset' ? 2 : 3));
}

const sourceFiles = (exts: string[]) => roots.flatMap((root) => walk(root, exts)).filter((f) => !isTest(f) && !f.endsWith('.d.ts'));

/** Every stylesheet: `css` templates in TS, and `.css` files. */
function stylesheets(): { file: string; css: string; line: number }[] {
  const templates = sourceFiles(['.ts']).flatMap((file) => {
    const source = stripComments(read(file), 'ts');
    return [...source.matchAll(CSS_TEMPLATE)].map((m) => ({
      file: rel(file),
      css: stripComments(m[1], 'css'),
      line: source.slice(0, m.index).split('\n').length,
    }));
  });
  const files = sourceFiles(['.css']).map((file) => ({ file: rel(file), css: stripComments(read(file), 'css'), line: 1 }));
  return [...templates, ...files];
}

function offending(test: (line: string) => boolean): string[] {
  return stylesheets().flatMap(({ file, css, line }) =>
    css
      .split('\n')
      .map((text, i) => [text, line + i] as const)
      .filter(([text]) => test(text))
      .map(([text, at]) => `${file}:${at}: ${text.trim()}`),
  );
}

describe.skipIf(!lit)('Lit and embed style rules', () => {
  it('finds the stylesheets of both packages', () => {
    const files = new Set(stylesheets().map((s) => s.file));
    expect(files.size).toBeGreaterThan(10);
    expect([...files].some((f) => f.startsWith('packages/embed/'))).toBe(true);
    expect([...files].some((f) => f.endsWith('.css'))).toBe(true);
  });

  it('detectors catch physical properties and allow logical ones', () => {
    const physical = (s: string) => PHYSICAL_PROPERTY.test(s) || PHYSICAL_VALUE.test(s) || isAsymmetricShorthand(s);
    for (const bad of [
      'margin-left: 0',
      'padding-right: x',
      'left: 0',
      ' width: 100%',
      'MIN-HEIGHT: x',
      'border-top: x',
      'border-bottom-color: x',
      'border-top-left-radius: x',
      'text-align: right',
      'float: left',
      'padding: 0 var(--ds-spacing-s) 0 0',
      'margin: a b c',
      'inset: 0 auto',
    ]) {
      expect(physical(bad), bad).toBe(true);
    }
    for (const ok of [
      'margin-inline-start: 0',
      'inset-inline-end: 0',
      'inline-size: 100%',
      'min-block-size: x',
      'border-block-end-color: x',
      'border-end-start-radius: x',
      'text-align: start',
      'overflow-y: auto',
      'box-shadow: inset 0 0 0 x',
      'padding: var(--ds-spacing-l)',
      'margin: 0',
      'inset: var(--ds-spacing-xxl)',
      'padding: calc(var(--a) * 2)',
      'padding-block: var(--a) 0',
    ]) {
      expect(physical(ok), ok).toBe(false);
    }
  });

  it('detectors catch length literals in any unit or case', () => {
    for (const bad of ['1px', '0.5REM', '2em', '100vh', '12pt', '50vw']) expect(LENGTH_LITERAL.test(`x: ${bad}`), bad).toBe(true);
    for (const ok of ['100%', '120ms', '1.2s', '0', 'var(--ds-size-unit)', 'item-1em-x']) expect(LENGTH_LITERAL.test(`x: ${ok}`), ok).toBe(false);
  });

  it('every stylesheet uses logical properties only', () => {
    expect([...offending((t) => PHYSICAL_PROPERTY.test(t) || PHYSICAL_VALUE.test(t) || isAsymmetricShorthand(t))]).toEqual([]);
  });

  it('every stylesheet hardcodes no lengths', () => {
    expect(offending((t) => LENGTH_LITERAL.test(t))).toEqual([]);
  });

  it('detector catches style writes outside stylesheets', () => {
    for (const bad of [
      'el.style.color = x',
      "el.style['color'] = x",
      'el.style = x',
      "el.style.setProperty('--x', y)",
      'el.style.cssText = x',
      "el.setAttribute('style', x)",
      'style=${styleMap(x)}',
      'unsafeCSS(x)',
      'sheet.replaceSync(x)',
      '<div style="color: x">',
    ]) {
      expect(STYLE_WRITE.test(bad), bad).toBe(true);
    }
    for (const ok of ['el.style.color === x', 'const s = getComputedStyle(el)', 'static styles = css``']) expect(STYLE_WRITE.test(ok), ok).toBe(false);
  });

  it('no inline styles or style writes in either package', () => {
    const hits = sourceFiles(['.ts']).flatMap((file) =>
      stripComments(read(file), 'ts')
        .split('\n')
        .map((text, i) => [text, i + 1] as const)
        .filter(([text]) => STYLE_WRITE.test(text))
        .map(([text, at]) => `${rel(file)}:${at}: ${text.trim()}`),
    );
    expect(hits).toEqual([]);
  });
});
