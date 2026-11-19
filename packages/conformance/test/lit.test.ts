/**
 * Lit-specific rules (proposal 001 §3.2, §3.4) for libraries that keep styles
 * in `css` tagged templates: every template in the library, not just the
 * registered contract components, uses tokens for sizes, logical properties
 * only (so `dir="rtl"` mirrors layout), and no inline styles in templates.
 */
import { describe, expect, it } from 'vitest';
import { componentLibraries } from '../src/libraries';
import { isTest, libraryRoot, read, rel, stripComments, walk } from './scan';

const lit = componentLibraries.find((lib) => lib.packageName === '@ds/lit');

const CSS_TEMPLATE = /\bcss`([^`]*)`/g;
const LENGTH_LITERAL = /(?<![\w-])\d*\.?\d+(?:px|rem)\b/;
/** Physical box properties: sides, corners and physical sizes. */
const PHYSICAL_PROPERTY =
  /(?:^|[\s;{])((?:margin|padding|inset|scroll-margin|scroll-padding)-(?:left|right|top|bottom)|border-(?:left|right|top|bottom)(?:-(?:color|style|width))?|border-(?:top|bottom)-(?:left|right)-radius|left|right|top|bottom|(?:min-|max-)?(?:width|height))\s*:/;
const PHYSICAL_VALUE = /(?:^|[\s;{])(?:float|clear|text-align|resize)\s*:\s*(?:left|right|horizontal|vertical)\b/;
/** Inline styles bypass the stylesheet rules (and strict-CSP hosts block them). */
const INLINE_STYLE = /\bstyle\s*=|\bstyleMap\b/;

function templates(): { file: string; css: string; line: number }[] {
  const files = walk(libraryRoot(lit!), ['.ts']).filter((f) => !isTest(f));
  return files.flatMap((file) => {
    const source = stripComments(read(file), 'ts');
    return [...source.matchAll(CSS_TEMPLATE)].map((m) => ({
      file: rel(file),
      css: stripComments(m[1], 'css'),
      line: source.slice(0, m.index).split('\n').length,
    }));
  });
}

function offending(pattern: RegExp): string[] {
  return templates().flatMap(({ file, css, line }) =>
    css
      .split('\n')
      .map((text, i) => [text, line + i] as const)
      .filter(([text]) => pattern.test(text))
      .map(([text, at]) => `${file}:${at}: ${text.trim()}`),
  );
}

describe.skipIf(!lit)('Lit library rules', () => {
  it('finds the css templates', () => {
    expect(templates().length).toBeGreaterThan(10);
  });

  it('detectors catch physical properties and allow logical ones', () => {
    const physical = (s: string) => PHYSICAL_PROPERTY.test(s) || PHYSICAL_VALUE.test(s);
    for (const bad of ['margin-left: 0', 'padding-right: x', 'left: 0', ' width: 100%', 'min-height: x', 'border-top: x', 'border-bottom-color: x', 'border-top-left-radius: x', 'text-align: right', 'float: left']) {
      expect(physical(bad), bad).toBe(true);
    }
    for (const ok of ['margin-inline-start: 0', 'inset-inline-end: 0', 'inline-size: 100%', 'min-block-size: x', 'border-block-end-color: x', 'border-end-start-radius: x', 'text-align: start', 'overflow-y: auto', 'box-shadow: inset 0 0 0 x']) {
      expect(physical(ok), ok).toBe(false);
    }
  });

  it('every css template uses logical properties only', () => {
    expect([...offending(PHYSICAL_PROPERTY), ...offending(PHYSICAL_VALUE)]).toEqual([]);
  });

  it('every css template hardcodes no px/rem lengths', () => {
    expect(offending(LENGTH_LITERAL)).toEqual([]);
  });

  it('templates use no inline styles: styling lives only in static css', () => {
    const files = walk(libraryRoot(lit!), ['.ts']).filter((f) => !isTest(f));
    const hits = files.flatMap((file) =>
      stripComments(read(file), 'ts')
        .split('\n')
        .map((text, i) => [text, i + 1] as const)
        .filter(([text]) => INLINE_STYLE.test(text))
        .map(([text, at]) => `${rel(file)}:${at}: ${text.trim()}`),
    );
    expect(hits).toEqual([]);
  });
});
