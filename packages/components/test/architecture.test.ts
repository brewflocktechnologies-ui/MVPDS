// @vitest-environment node
/**
 * Architecture acceptance tests (ACCEPTANCE-TESTS.md #1, #2, #3, #10, #11, #12).
 *
 * These scan source files on disk, so they guard the whole monorepo (packages
 * and apps), not just what this package happens to import.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { canonicalTokenNames, cssVarName } from '../../tokens/src/canonical';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '../../..');
const componentsSrc = join(repoRoot, 'packages', 'components', 'src');
const webSrc = join(repoRoot, 'apps', 'web', 'src');

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'storybook-static', 'coverage', '.turbo']);

function walk(dir: string, exts: string[]): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    let stats;
    try {
      stats = statSync(full);
    } catch {
      continue; // file vanished while another agent/tool was writing
    }
    if (stats.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) out.push(...walk(full, exts));
    } else if (exts.some((ext) => entry.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function read(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

const rel = (file: string) => relative(repoRoot, file).split(sep).join('/');
const isTest = (file: string) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
const isStory = (file: string) => /\.stories\.[cm]?[jt]sx?$/.test(file);

/** Every `src` directory under packages/* and apps/*. */
function sourceRoots(): string[] {
  const roots: string[] = [];
  for (const group of ['packages', 'apps']) {
    const groupDir = join(repoRoot, group);
    if (!existsSync(groupDir)) continue;
    for (const name of readdirSync(groupDir)) {
      const src = join(groupDir, name, 'src');
      if (existsSync(src) && statSync(src).isDirectory()) roots.push(src);
    }
  }
  return roots;
}

/** Remove comments while keeping line structure (so reported line numbers stay right). */
function stripComments(source: string, kind: 'css' | 'ts'): string {
  const blanked = (m: string) => m.replace(/[^\n]/g, ' ');
  let out = source.replace(/\/\*[\s\S]*?\*\//g, blanked);
  if (kind === 'ts') {
    // Line comments: `//` not preceded by `:` (keeps URLs like https://...).
    out = out.replace(/(^|[^:\\])\/\/[^\n]*/g, (m, lead: string) => lead + blanked(m.slice(lead.length)));
  }
  return out;
}

const kindOf = (file: string): 'css' | 'ts' => (file.endsWith('.css') ? 'css' : 'ts');

// ---------------------------------------------------------------------------
// 1-3. Exactly one implementation of each component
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

function filesDefining(name: string): string[] {
  const patterns = definitionPatterns(name);
  const files = sourceRoots().flatMap((root) => walk(root, ['.ts', '.tsx', '.js', '.jsx']));
  return files
    .filter((f) => !isTest(f))
    .filter((f) => {
      const code = stripComments(read(f), 'ts');
      return patterns.some((p) => p.test(code));
    })
    .map(rel);
}

describe('single implementation (acceptance 1-3)', () => {
  it.each([
    ['Button', 'packages/components/src/Button/Button.tsx'],
    ['Input', 'packages/components/src/Input/Input.tsx'],
    ['Card', 'packages/components/src/Card/Card.tsx'],
  ])('exactly one %s implementation exists, in %s', (name, expected) => {
    expect(filesDefining(name)).toEqual([expected]);
  });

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

  if (kind === 'css') {
    // Named colours inside declaration values: `prop: value;`
    const decl = /(^|[;{\s])(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;{}]+)/g;
    for (const m of source.matchAll(decl)) {
      const value = neutraliseVars(m[3]);
      // `a:hover {` style selectors have no declaration value context; skip selector-like matches.
      if (/^[\w-]+\s*\{/.test(m[3])) continue;
      if (NAMED_COLOR.test(value)) push(m.index! + m[1].length, `${m[2]}: ${m[3]}`, 'named colour');
    }
  } else {
    for (const m of source.matchAll(TS_STYLE_VALUE)) {
      if (NAMED_COLOR.test(neutraliseVars(m[2]))) push(m.index!, m[0], 'named colour in inline style');
    }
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
  });

  it('packages/components/src has no hardcoded colours', () => {
    const files = walk(componentsSrc, STYLE_EXTS).filter((f) => !isTest(f));
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap(findColourViolations)).toEqual([]);
  });

  it('apps/web/src has no hardcoded colours (whatever exists)', () => {
    const files = walk(webSrc, STYLE_EXTS).filter((f) => !isTest(f));
    expect(files.flatMap(findColourViolations)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 11-12. No Material / Fluent vocabulary in components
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

describe('no vendor vocabulary in components (acceptance 11, 12)', () => {
  const files = walk(componentsSrc, ['.css', '.ts', '.tsx']).filter((f) => !isStory(f));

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

describe('components only reference canonical tokens', () => {
  const canonicalVars = new Set(canonicalTokenNames.map((n) => cssVarName(n)));
  const files = walk(componentsSrc, ['.css', '.ts', '.tsx']).filter((f) => !isTest(f));
  const cssFiles = files.filter((f) => f.endsWith('.css'));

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

  it('component CSS consumes no non-canonical custom properties', () => {
    const foreign: string[] = [];
    for (const file of cssFiles) {
      const source = stripComments(read(file), 'css');
      for (const m of source.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!m[1].startsWith('--ds-')) foreign.push(`${rel(file)}: ${m[1]}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it('component CSS hardcodes no px/rem lengths (sizes come from tokens)', () => {
    const literals: string[] = [];
    for (const file of cssFiles) {
      const source = stripComments(read(file), 'css');
      source.split('\n').forEach((text, i) => {
        if (/(?<![\w-])\d*\.?\d+(?:px|rem)\b/.test(text)) literals.push(`${rel(file)}:${i + 1}: ${text.trim()}`);
      });
    }
    expect(literals).toEqual([]);
  });

  it('every component stylesheet is imported by its component', () => {
    for (const name of ['Button', 'Input', 'Card']) {
      const tsx = read(join(componentsSrc, name, `${name}.tsx`));
      expect(tsx).toContain(`import './${name}.css'`);
    }
  });
});
