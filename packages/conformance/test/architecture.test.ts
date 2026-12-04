/**
 * Architecture acceptance tests (ACCEPTANCE-TESTS.md #1, #2, #3, #10, #11, #12),
 * registry-driven: every rule runs over every library in `componentLibraries`.
 *
 * These scan source files on disk, so they guard the whole monorepo (packages
 * and apps), not just what one library happens to import.
 */
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveRules } from '@ds/tokens';
import { canonicalTokenNames, canonicalTokens, cssVarName } from '@ds/tokens/canonical';
import { contractComponentNames, contractNamesFor } from '../src/contract';
import { componentLibraries, type ComponentLibrary } from '../src/libraries';
import {
  abs,
  appSourceRoots,
  isStory,
  isTest,
  kindOf,
  libraryFile,
  libraryRoot,
  read,
  rel,
  sourceRoots,
  stripComments,
  walk,
} from './scan';
import { inlineStyleLengths, isLayoutDeclaration, physicalDeclarations } from './source';

const libraryCases = componentLibraries.map((lib) => [lib.id, lib] as const);

/** Every `var(--x, fallback)` in a source, with its fallback (nested parentheses included). */
export function varFallbacks(source: string): Array<{ name: string; fallback: string }> {
  const found: Array<{ name: string; fallback: string }> = [];
  for (const m of source.matchAll(/var\(\s*(--[\w-]+)\s*,/g)) {
    let depth = 1;
    let end = m.index + m[0].length;
    for (; end < source.length && depth > 0; end += 1) depth += source[end] === '(' ? 1 : source[end] === ')' ? -1 : 0;
    found.push({ name: m[1]!, fallback: source.slice(m.index + m[0].length, end - 1).trim() });
  }
  return found;
}

/**
 * The fallback a token may carry: its derive rule (an alias's token as `var()`, or a constant), so a
 * version published before the token existed renders as if it had been recompiled. Tokens from
 * 1.0.0 are in every published version and get none.
 */
export function fallbackFor(varName: string): string | undefined {
  const def = canonicalTokens.find((t) => cssVarName(t.name) === varName);
  const rule = def && def.since !== '1.0.0' ? deriveRules[def.name] : undefined;
  if (!rule) return undefined;
  return rule.kind === 'alias' ? `var(${cssVarName(rule.from)})` : rule.value;
}

// ---------------------------------------------------------------------------
// 1-3. Exactly one implementation of each component per library, none elsewhere
// ---------------------------------------------------------------------------

function definitionPatterns(name: string): RegExp[] {
  return [
    // function Button(...) / function Button<...>( / export default function Button
    new RegExp(`\\bfunction\\s+${name}\\s*[(<]`),
    // const Button = ... / const Button: FC<...> = ...
    new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*(?::[^=;]+)?=(?!=)`),
    // class Button extends ...
    new RegExp(`\\bclass\\s+${name}\\b`),
  ];
}

/** Files defining any of the given identifiers (a component's export name in each library). */
function filesDefining(names: string[]): string[] {
  const patterns = [...new Set(names)].flatMap(definitionPatterns);
  const files = sourceRoots().flatMap((root) => walk(root, ['.ts', '.tsx', '.js', '.jsx']));
  return files
    .filter((f) => !isTest(f) && !isStory(f))
    .filter((f) => {
      const code = stripComments(read(f), 'ts');
      return patterns.some((p) => p.test(code));
    })
    .map(rel)
    .sort();
}

describe('single implementation (acceptance 1-3)', () => {
  it('the registry has libraries, and each registers exactly the contract components it implements', () => {
    expect(componentLibraries.length).toBeGreaterThan(0);
    for (const lib of componentLibraries) {
      expect(Object.keys(lib.components).sort(), lib.id).toEqual(contractNamesFor(lib.id).sort());
    }
  });

  it.each(contractComponentNames)(
    'exactly one %s per registered library, and none elsewhere in packages/*/src or apps/*/src',
    (name) => {
      const implementing = componentLibraries.filter((lib) => lib.components[name]);
      const expected = implementing.map((lib) => `${lib.root}/${lib.components[name]!.source}`).sort();
      const exportNames = [name, ...implementing.map((lib) => lib.components[name]!.exportName ?? name)];
      expect(filesDefining(exportNames)).toEqual(expected);
    },
  );

  it('detection recognises the common definition forms and ignores usages/re-exports', () => {
    const [fn, binding, cls] = definitionPatterns('Button');
    const isDef = (s: string) => [fn, binding, cls].some((p) => p.test(s));
    expect(isDef('export function Button(props) {}')).toBe(true);
    expect(isDef('export default function Button<T>(p: T) {}')).toBe(true);
    expect(isDef('export const Button = forwardRef(function Inner() {})')).toBe(true);
    expect(isDef('const Button: React.FC<Props> = () => null;')).toBe(true);
    expect(isDef('class Button extends React.Component {}')).toBe(true);
    expect(isDef("export { Button } from './Button/Button';")).toBe(false);
    expect(isDef("import { Button } from '@ds/components';")).toBe(false);
    expect(isDef('<Button variant="primary">Save</Button>')).toBe(false);
    expect(isDef('function IconButton() {}')).toBe(false);
    expect(isDef('const ButtonGroup = () => null')).toBe(false);
    expect(isDef('if (Button === x) {}')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 10. No hardcoded colours
// ---------------------------------------------------------------------------

const CSS_NAMED_COLORS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black', 'blanchedalmond',
  'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse', 'chocolate', 'coral', 'cornflowerblue',
  'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan', 'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey',
  'darkkhaki', 'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon',
  'darkseagreen', 'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink',
  'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen', 'fuchsia',
  'gainsboro', 'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow', 'grey', 'honeydew', 'hotpink',
  'indianred', 'indigo', 'ivory', 'khaki', 'lavender', 'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue',
  'lightcoral', 'lightcyan', 'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink',
  'lightsalmon', 'lightseagreen', 'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue',
  'lightyellow', 'lime', 'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine', 'mediumblue',
  'mediumorchid', 'mediumpurple', 'mediumseagreen', 'mediumslateblue', 'mediumspringgreen', 'mediumturquoise',
  'mediumvioletred', 'midnightblue', 'mintcream', 'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace',
  'olive', 'olivedrab', 'orange', 'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise',
  'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple',
  'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna',
  'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow', 'springgreen', 'steelblue', 'tan', 'teal',
  'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white', 'whitesmoke', 'yellow', 'yellowgreen',
  // System colours that would also bypass tokens.
  'canvas', 'canvastext', 'buttonface', 'buttontext', 'highlight', 'highlighttext', 'graytext', 'linktext',
];

const HEX_COLOR = /(?<![\w&#-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/;
const COLOR_FUNCTION = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\s*\(/i;
const NAMED_COLOR = new RegExp(`(?<![\\w-])(?:${CSS_NAMED_COLORS.join('|')})(?![\\w-])`, 'i');

/** Colour-carrying style properties in JS/TS inline styles (camelCase or kebab-case). */
const TS_STYLE_VALUE =
  /\b(?:color|background(?:Color)?|border(?:Top|Right|Bottom|Left|Block|Inline)?(?:Color)?|outline(?:Color)?|fill|stroke|(?:box|text)Shadow|caretColor|accentColor|textDecorationColor|columnRuleColor)\s*:\s*(['"`])([^'"`\n]*)\1/g;

/** Body of a Lit css`…` tagged template. */
const LIT_CSS_TEMPLATE = /\bcss`([^`]*)`/g;

interface Violation {
  file: string;
  line: number;
  text: string;
  reason: string;
}

function lineAt(source: string, index: number): number {
  return source.slice(0, index).split('\n').length;
}

/** Strip var(...) references and custom-property names so token names never look like colours. */
function neutraliseVars(value: string): string {
  return value.replace(/var\(\s*--[\w-]+\s*(?:,[^)]*)?\)/g, ' ').replace(/--[\w-]+/g, ' ');
}

function findColourViolations(file: string): Violation[] {
  const kind = kindOf(file);
  const source = stripComments(read(file), kind);
  const violations: Violation[] = [];
  const push = (index: number, text: string, reason: string) =>
    violations.push({ file: rel(file), line: lineAt(source, index), text: text.trim(), reason });

  // Hex and colour functions anywhere in code.
  const lines = source.split('\n');
  lines.forEach((text, i) => {
    const offset = lines.slice(0, i).join('\n').length + (i ? 1 : 0);
    const scan = kind === 'css' ? neutraliseVars(text) : text;
    if (HEX_COLOR.test(scan)) push(offset, text, 'hex colour');
    if (COLOR_FUNCTION.test(scan)) push(offset, text, 'colour function');
  });

  // Named colours inside declaration values: `prop: value;`
  const namedColoursInCss = (css: string, offset: number) => {
    const decl = /(^|[;{\s])(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;{}]+)/g;
    for (const m of css.matchAll(decl)) {
      const value = neutraliseVars(m[3]);
      // `a:hover {` style selectors have no declaration value context; skip selector-like matches.
      if (/^[\w-]+\s*\{/.test(m[3])) continue;
      if (NAMED_COLOR.test(value)) push(offset + m.index! + m[1].length, `${m[2]}: ${m[3]}`, 'named colour');
    }
  };

  if (kind === 'css') {
    namedColoursInCss(source, 0);
  } else {
    for (const m of source.matchAll(TS_STYLE_VALUE)) {
      if (NAMED_COLOR.test(neutraliseVars(m[2]))) push(m.index!, m[0], 'named colour in inline style');
    }
    // Lit `css` tagged templates are stylesheets: check their declarations as CSS.
    for (const m of source.matchAll(LIT_CSS_TEMPLATE)) namedColoursInCss(m[1], m.index! + m[0].indexOf(m[1]));
  }
  return violations;
}

const STYLE_EXTS = ['.css', '.ts', '.tsx'];

describe('no hardcoded colours (acceptance 10)', () => {
  it('detector catches the forms it is meant to catch', () => {
    const probe = (s: string) => HEX_COLOR.test(s) || COLOR_FUNCTION.test(s) || NAMED_COLOR.test(neutraliseVars(s));
    expect(probe('color: #fff;')).toBe(true);
    expect(probe('background: #0f6cbd')).toBe(true);
    expect(probe('box-shadow: 0 1px 2px rgba(0,0,0,.2)')).toBe(true);
    expect(probe('color: hsl(210 50% 40%)')).toBe(true);
    expect(probe('color: oklch(0.6 0.1 250)')).toBe(true);
    expect(probe('border-color: red')).toBe(true);
    expect(probe('color: var(--ds-color-foreground-1)')).toBe(false);
    expect(probe('background: transparent')).toBe(false);
    expect(probe('fill: currentColor')).toBe(false);
    expect(probe('white-space: nowrap')).toBe(false);
    expect(probe("href='#main'")).toBe(false);
    // Lit css`…` templates are extracted and checked as CSS.
    const litCss = [...'static styles = css`.x { color: red; }`;'.matchAll(LIT_CSS_TEMPLATE)].map((m) => m[1]);
    expect(litCss).toEqual(['.x { color: red; }']);
  });

  it.each(libraryCases)('library "%s" has no hardcoded colours', (_id, lib) => {
    const files = walk(libraryRoot(lib), STYLE_EXTS).filter((f) => !isTest(f));
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap(findColourViolations)).toEqual([]);
  });

  it('the embed (@ds/embed) has no hardcoded colours', () => {
    const files = walk(abs('packages/embed/src'), STYLE_EXTS).filter((f) => !isTest(f));
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap(findColourViolations)).toEqual([]);
  });

  it('every apps/*/src has no hardcoded colours (whatever apps exist)', () => {
    const files = appSourceRoots()
      .flatMap((root) => walk(root, STYLE_EXTS))
      .filter((f) => !isTest(f));
    expect(files.flatMap(findColourViolations)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 11-12. No Material / Fluent vocabulary in component libraries
// ---------------------------------------------------------------------------

const VENDOR_VOCABULARY: Array<[string, RegExp]> = [
  ['Material system token (md-sys)', /md[-.]sys/i],
  ['Material CSS var (--md-)', /--md-/i],
  ['Material reference token (md.ref / md-ref)', /md[-.]ref/i],
  ['"material"', /material/i],
  ['"m3"', /(?<![a-z0-9])m3(?![a-z0-9])/i],
  ['"fluent"', /fluent/i],
  ['Fluent token (colorBrand...)', /colorBrand/],
  ['Fluent token (colorNeutral...)', /colorNeutral/],
  ['Fluent token (colorStatus/colorStroke/colorSubtle...)', /\bcolor(?:Status|Stroke|Subtle|Compound|Palette)[A-Z]/],
  ['Fluent token (spacingHorizontal/borderRadius.../fontSizeBase...)', /\b(?:spacingHorizontal|spacingVertical|borderRadius(?:Small|Medium|Large|XLarge|Circular)|fontSizeBase|fontSizeHero|lineHeightBase|strokeWidth(?:Thin|Thick)|fontWeight(?:Regular|Medium|Semibold|Bold))\b/],
  ['Fluent package (@fluentui)', /@fluentui/i],
  ['Fluent CSS var (--fui / --color-neutral)', /--(?:fui|colorNeutral|colorBrand)/i],
];

describe.each(libraryCases)('no vendor vocabulary in library "%s" (acceptance 11, 12)', (_id, lib) => {
  const files = walk(libraryRoot(lib), ['.css', '.ts', '.tsx']).filter((f) => !isStory(f));

  it('scans the component sources', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('contains no Material 3 or Fluent 2 tokens or names', () => {
    const hits: Violation[] = [];
    for (const file of files) {
      const source = read(file);
      source.split('\n').forEach((text, i) => {
        for (const [reason, re] of VENDOR_VOCABULARY) {
          if (re.test(text)) hits.push({ file: rel(file), line: i + 1, text: text.trim(), reason });
        }
      });
    }
    expect(hits).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Canonical contract: every referenced --ds-* var exists
// ---------------------------------------------------------------------------

describe.each(libraryCases)('library "%s" only references canonical tokens', (_id, lib: ComponentLibrary) => {
  const canonicalVars = new Set(canonicalTokenNames.map((n) => cssVarName(n)));
  const files = walk(libraryRoot(lib), ['.css', '.ts', '.tsx']).filter((f) => !isTest(f));
  // Style sources: every CSS file, plus registered style files of any kind (e.g. Lit `css` templates in .ts).
  const registeredStyles = Object.values(lib.components).flatMap((e) => (e ? e.styles.map((s) => libraryFile(lib, s)) : []));
  const cssFiles = [...new Set([...files.filter((f) => f.endsWith('.css')), ...registeredStyles])];

  it('every var(--ds-*) used in component CSS/TS exists in canonical.ts', () => {
    const unknown: string[] = [];
    let total = 0;
    for (const file of files) {
      const source = stripComments(read(file), kindOf(file));
      for (const m of source.matchAll(/--ds-[a-z0-9-]+/gi)) {
        total += 1;
        if (!canonicalVars.has(m[0])) unknown.push(`${rel(file)}: ${m[0]}`);
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(unknown).toEqual([]);
  });

  it('a var(--ds-*) fallback only backs a token added after 1.0.0, and equals its derive rule', () => {
    const wrong: string[] = [];
    for (const file of files) {
      const source = stripComments(read(file), kindOf(file));
      for (const { name, fallback } of varFallbacks(source)) {
        const expected = fallbackFor(name);
        if (fallback !== expected) wrong.push(`${rel(file)}: var(${name}, ${fallback}) should fall back to ${expected ?? 'nothing'}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('component CSS consumes no non-canonical custom properties', () => {
    const foreign: string[] = [];
    for (const file of cssFiles) {
      const source = stripComments(read(file), kindOf(file));
      for (const m of source.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!m[1].startsWith('--ds-')) foreign.push(`${rel(file)}: ${m[1]}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it('component CSS hardcodes no px/rem lengths (sizes come from tokens)', () => {
    const literals: string[] = [];
    for (const file of cssFiles) {
      const source = stripComments(read(file), kindOf(file));
      source.split('\n').forEach((text, i) => {
        // Layout breakpoints / containers in a Tailwind theme are the one allowed exception.
        const layout = /^\s*(--[\w-]+)\s*:\s*([^;]+);\s*$/.exec(text);
        if (layout && isLayoutDeclaration([layout[1], layout[2].trim()])) return;
        if (/(?<![\w-])\d*\.?\d+(?:px|rem)\b/.test(text)) literals.push(`${rel(file)}:${i + 1}: ${text.trim()}`);
      });
    }
    expect(literals).toEqual([]);
  });

  it('component CSS uses logical properties only: no physical left/right (RTL, proposal §3.4)', () => {
    // Tailwind libraries' registered styles are class strings; tailwind.test.ts checks what they compile to.
    const styleFiles = lib.tailwind ? cssFiles.filter((f) => f.endsWith('.css')) : cssFiles;
    const physical = styleFiles.flatMap((file) =>
      physicalDeclarations(stripComments(read(file), kindOf(file))).map((hit) => `${rel(file)}:${hit}`),
    );
    expect(physical).toEqual([]);
  });

  it('every component stylesheet is imported by its component', () => {
    for (const [name, entry] of Object.entries(lib.components)) {
      if (!entry) continue;
      const source = read(libraryFile(lib, entry.source));
      expect(source, `${name}: ${entry.source} is missing`).not.toBe('');
      for (const style of entry.styles.filter((s) => s.endsWith('.css'))) {
        let spec = posix.relative(posix.dirname(entry.source), style);
        if (!spec.startsWith('.')) spec = `./${spec}`;
        expect(source, `${entry.source} must import ${spec}`).toContain(`import '${spec}'`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Apps: logical properties and no hardcoded lengths in inline styles
// ---------------------------------------------------------------------------

describe('app styles', () => {
  it('detectors: physical declarations and inline px / numeric lengths', () => {
    expect(physicalDeclarations('a { margin-left: 0; padding-right: 1px; left: 0; text-align: right; border-left-color: red; }')).toHaveLength(1);
    expect(physicalDeclarations('a {\n margin-left: 0;\n right: 0;\n text-align: left;\n border-top-right-radius: 0;\n}')).toHaveLength(4);
    expect(physicalDeclarations('a {\n margin-inline-start: 0;\n inset-inline-end: 0;\n text-align: start;\n top: 0;\n}')).toEqual([]);
  });

  it('app CSS uses logical properties only: no physical left/right (RTL, proposal §3.4)', () => {
    const physical = appSourceRoots()
      .flatMap((root) => walk(root, ['.css']))
      .flatMap((file) => physicalDeclarations(stripComments(read(file), 'css')).map((hit) => `${rel(file)}:${hit}`));
    expect(physical).toEqual([]);
  });

  it('inline styles in apps hardcode no lengths (px strings, or bare numbers React renders as px)', () => {
    const files = appSourceRoots()
      .flatMap((root) => walk(root, ['.tsx', '.jsx']))
      .filter((f) => !isTest(f));
    expect(files.flatMap((f) => inlineStyleLengths(f).map((hit) => `${rel(f)}:${hit}`))).toEqual([]);
  });
});

describe('var() fallbacks', () => {
  it('reads a fallback with nested parentheses, and knows each 1.3.0 token rule', () => {
    expect(varFallbacks('a: var(--ds-x, var(--ds-y)); b: calc(var(--ds-z, 180) * 1deg); c: var(--ds-w);')).toEqual([
      { name: '--ds-x', fallback: 'var(--ds-y)' },
      { name: '--ds-z', fallback: '180' },
    ]);
    expect(fallbackFor('--ds-color-brand-ring')).toBe('var(--ds-color-brand-stroke)');
    expect(fallbackFor('--ds-motion-duration-loop')).toBe('1200ms');
    expect(fallbackFor('--ds-color-brand-background')).toBeUndefined();
  });
});
