/**
 * Tailwind and shadcn rules (proposal 001 §3.4, §4, §6):
 *  - the token theme compiles as claimed (`h-9` → `calc(var(--ds-size-unit) * 9)`)
 *    and holds only canonical tokens (plus layout breakpoints / containers);
 *  - every class used in a library or a Tailwind app compiles (typos fail), with
 *    no arbitrary values or properties, colour opacity modifiers, palette classes
 *    or physical left/right properties;
 *  - app CSS cannot reintroduce raw values through @theme, @utility or @apply;
 *  - the shadcn bridge maps only to canonical tokens;
 *  - Radix is banned everywhere (Base UI only, §10.3).
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { componentLibraries } from '../src/libraries';
import {
  SCRIPT_EXTS,
  appSourceRoots,
  isTest,
  libraryFile,
  libraryRoot,
  read,
  rel,
  repoRoot,
  sourceRoots,
  stripComments,
  tailwindAppRoots,
  walk,
} from './scan';
import {
  atRuleBlocks,
  classStrings,
  classTokens,
  declarations,
  isAllowedThemeDeclaration,
  isTokenBacked,
  physicalDeclarations,
  themeDeclarations,
  utilityRules,
} from './source';
import { candidatesIn, layer, tailwindCompiler, tailwindDesignSystem, type TailwindDesignSystem } from './tailwind';

const tailwindLibraries = componentLibraries.filter((lib) => lib.tailwind);
const libraryCases = tailwindLibraries.map((lib) => [lib.id, lib] as const);

it('at least one registered library is styled with Tailwind', () => {
  expect(tailwindLibraries.length).toBeGreaterThan(0);
});

// ---------------------------------------------------------------------------
// Token theme
// ---------------------------------------------------------------------------

describe.each(libraryCases)('token theme of library "%s"', (_id, lib) => {
  const stylesheet = stripComments(read(libraryFile(lib, lib.tailwind!.stylesheet)), 'css');

  it('resets Tailwind defaults; defines only tokens, plus layout breakpoints and containers', () => {
    const decls = themeDeclarations(stylesheet);
    expect(decls[0]).toEqual(['--*', 'initial']);
    expect(stylesheet).toMatch(/@theme\s+inline\s*\{/);
    expect(decls.slice(1).filter((d) => !isAllowedThemeDeclaration(d))).toEqual([]);
    expect(decls.some(([name]) => name === '--breakpoint-md')).toBe(true);
  });

  it('dark: follows the selected design-system mode', () => {
    expect(stylesheet).toContain('@custom-variant dark (&:where([data-ds-mode=dark], [data-ds-mode=dark] *));');
  });

  it('compiles spacing to the density unit: h-9 → calc(var(--ds-size-unit) * 9)', async () => {
    const compiler = await tailwindCompiler(lib);
    const utilities = layer(compiler.build(['h-9', 'h-control', 'bg-brand']), 'utilities');
    expect(utilities).toMatch(/\.h-9\s*\{\s*height:\s*calc\(var\(--ds-size-unit\) \* 9\);\s*\}/);
    expect(utilities).toMatch(/\.h-control\s*\{\s*height:\s*var\(--ds-size-control-height\);\s*\}/);
    expect(utilities).toMatch(/\.bg-brand\s*\{\s*background-color:\s*var\(--ds-color-brand-background\);\s*\}/);
  });

  it('has no default palette, but keeps layout variants', async () => {
    const compiler = await tailwindCompiler(lib);
    expect(layer(compiler.build(['bg-blue-500', 'text-white', 'border-gray-200']), 'utilities')).toBe('');
    expect(layer(compiler.build(['md:flex', 'max-w-md']), 'utilities')).toMatch(/@media \(width >= 48rem\)/);
  });
});

// ---------------------------------------------------------------------------
// Classes: every class compiles, only token utilities, logical properties
// ---------------------------------------------------------------------------

const PALETTE =
  /^(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}$|^(?:black|white)$/;

/** Why a class bypasses the tokens (empty when it is a token utility or not a utility at all). */
function utilityProblems(design: TailwindDesignSystem, raw: string): string[] {
  const problems: string[] = [];
  const css = () => design.candidatesToCss([raw])[0];
  for (const candidate of design.parseCandidate(raw)) {
    if (candidate.kind === 'arbitrary') {
      if (css()) problems.push('arbitrary property');
      continue;
    }
    if (candidate.kind !== 'functional' || !candidate.value) continue;
    if (candidate.value.kind === 'arbitrary') {
      if (css()) problems.push('arbitrary value');
    } else if (PALETTE.test(candidate.value.value)) {
      problems.push('default palette');
    }
    if (candidate.modifier && css()?.includes('color-mix(')) problems.push('colour opacity modifier');
  }
  return problems;
}

/** Physical left/right declarations a compiled class produces. */
function physicalClass(design: TailwindDesignSystem, raw: string): boolean {
  const css = design.candidatesToCss([raw])[0];
  return Boolean(css && physicalDeclarations(css).length > 0);
}

/** The `@utility` rules of an app's stylesheets. */
const appUtilitiesIn = (root: string) =>
  walk(root, ['.css'])
    .flatMap((f) => utilityRules(stripComments(read(f), 'css')))
    .join('\n');

const scriptFiles = (roots: string[]) => roots.flatMap((root) => walk(root, SCRIPT_EXTS)).filter((f) => !isTest(f));
const astFiles = (roots: string[]) => scriptFiles(roots).filter((f) => !f.endsWith('.mdx'));

describe.each(libraryCases)('classes used with library "%s"', (_id, lib) => {
  it('detectors catch arbitrary values, opacity modifiers, palette classes and physical sides', async () => {
    const design = await tailwindDesignSystem(lib);
    for (const bad of ['h-[37px]', 'bg-(--brand)', '[color:red]', 'bg-brand/90', 'text-foreground-1/50', 'bg-blue-500', 'hover:text-white']) {
      expect(utilityProblems(design, bad), bad).not.toEqual([]);
    }
    for (const good of ['h-9', 'bg-brand', 'hover:bg-brand-hover', '[&>svg]:size-em', 'text-300', 'focus-visible:focus-ring', 'text-sm']) {
      expect(utilityProblems(design, good), good).toEqual([]);
    }
    for (const physical of ['pl-s', 'mr-2', 'left-0', 'border-l', 'text-left', 'rounded-tl-control', 'float-right']) {
      expect(physicalClass(design, physical), physical).toBe(true);
    }
    for (const logical of ['ps-s', 'me-2', 'start-0', 'border-s', 'text-start', 'rounded-ss-control', 'px-s', 'top-0']) {
      expect(physicalClass(design, logical), logical).toBe(false);
    }
  });

  it('only token utilities anywhere (library and every app): no arbitrary values, opacity modifiers or palette classes', async () => {
    const design = await tailwindDesignSystem(lib);
    const files = scriptFiles([libraryRoot(lib), ...appSourceRoots()]);
    expect(files.length).toBeGreaterThan(0);
    const findings = files.flatMap((f) =>
      candidatesIn(f).flatMap((raw) => utilityProblems(design, raw).map((reason) => `${rel(f)}: ${raw} (${reason})`)),
    );
    expect(findings).toEqual([]);
  });

  it('every class in the library and in Tailwind apps compiles (a typo like bg-brnd fails)', async () => {
    // The library's classes, and in an app also the app's own @utility rules (token-only, checked below).
    const roots = [libraryRoot(lib), ...tailwindAppRoots()];
    const designs = await Promise.all(roots.map((root, i) => tailwindDesignSystem(lib, i === 0 ? '' : appUtilitiesIn(root))));
    expect(roots.slice(1).length).toBeGreaterThan(0);
    const unknown = roots.flatMap((root, i) =>
      astFiles([root]).flatMap((f) =>
        classStrings(f).flatMap((s) =>
          classTokens(s)
            .filter((token) => !designs[i]!.candidatesToCss([token])[0])
            .map((token) => `${rel(f)}:${s.line}: ${token}`),
        ),
      ),
    );
    expect(unknown).toEqual([]);
  });

  it('an app’s own @utility classes compile in that app only', async () => {
    const appCss = '@utility panel-x { padding: var(--ds-spacing-s); }';
    expect((await tailwindDesignSystem(lib, appCss)).candidatesToCss(['panel-x'])[0]).toContain('var(--ds-spacing-s)');
    expect((await tailwindDesignSystem(lib)).candidatesToCss(['panel-x'])[0]).toBeFalsy();
  });

  it('the compile check sees cva variants, cn arguments and className expressions', () => {
    const button = classStrings(libraryFile(lib, lib.components.Button!.source)).flatMap(classTokens);
    expect(button).toEqual(expect.arrayContaining(['bg-brand', 'min-h-control-small', 'disabled:bg-transparent', 'p-0']));
    expect(button).not.toContain('secondary'); // a defaultVariants value, not a class
  });

  it('logical properties only: no class compiles to a physical left/right property (RTL)', async () => {
    const design = await tailwindDesignSystem(lib);
    const physical = astFiles([libraryRoot(lib), ...appSourceRoots()]).flatMap((f) =>
      classStrings(f).flatMap((s) =>
        classTokens(s)
          .filter((token) => physicalClass(design, token))
          .map((token) => `${rel(f)}:${s.line}: ${token}`),
      ),
    );
    expect(physical).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// App CSS: @theme / @utility / @apply cannot smuggle raw values in
// ---------------------------------------------------------------------------

/** Problems in an app stylesheet's Tailwind at-rules. */
function appCssFindings(design: TailwindDesignSystem, css: string): string[] {
  const findings: string[] = [];
  for (const decl of themeDeclarations(css)) {
    if (!isAllowedThemeDeclaration(decl)) findings.push(`@theme ${decl[0]}: ${decl[1]}`);
  }
  for (const body of atRuleBlocks(css, 'utility')) {
    for (const [prop, value] of declarations(body)) {
      const plain = /^(?:[a-z-]+(?:\s+[a-z-]+)*|0)$/i.test(value);
      if (!plain && !isTokenBacked(value)) findings.push(`@utility ${prop}: ${value}`);
    }
  }
  for (const m of css.matchAll(/@apply\s+([^;]+);/g)) {
    for (const raw of m[1].trim().split(/\s+/)) {
      if (!design.candidatesToCss([raw])[0]) findings.push(`@apply ${raw}: does not compile`);
      for (const reason of utilityProblems(design, raw)) findings.push(`@apply ${raw}: ${reason}`);
      if (physicalClass(design, raw)) findings.push(`@apply ${raw}: physical side`);
    }
  }
  return findings;
}

describe.each(libraryCases)('app stylesheets with library "%s"', (_id, lib) => {
  it('detector rejects raw values in @theme, @utility and @apply', async () => {
    const design = await tailwindDesignSystem(lib);
    expect(appCssFindings(design, '@theme { --color-x: #fff; --spacing-y: 3px; --breakpoint-3xl: 120rem; }')).toEqual([
      '@theme --color-x: #fff',
      '@theme --spacing-y: 3px',
    ]);
    expect(appCssFindings(design, '@utility card-x { padding: 12px; display: flex; gap: var(--ds-spacing-s); }')).toEqual([
      '@utility padding: 12px',
    ]);
    expect(appCssFindings(design, '.a { @apply bg-brand h-[3px] bg-brnd pl-s; }')).toEqual([
      '@apply h-[3px]: arbitrary value',
      '@apply bg-brnd: does not compile',
      '@apply pl-s: physical side',
    ]);
  });

  it('no app stylesheet uses @theme, @utility or @apply with a non-token value', async () => {
    const design = await tailwindDesignSystem(lib);
    const findings = appSourceRoots()
      .flatMap((root) => walk(root, ['.css']))
      .flatMap((f) => appCssFindings(design, stripComments(read(f), 'css')).map((x) => `${rel(f)}: ${x}`));
    expect(findings).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// shadcn bridge
// ---------------------------------------------------------------------------

const SHADCN_VARIABLES = [
  'background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground', 'primary',
  'primary-foreground', 'secondary', 'secondary-foreground', 'muted', 'muted-foreground', 'accent',
  'accent-foreground', 'destructive', 'border', 'input', 'ring', 'radius',
];

/** shadcn utility names blocks rely on that Tailwind's defaults would otherwise provide. */
const SHADCN_THEME_NAMES = ['--font-sans', '--font-mono', '--text-xs', '--text-sm', '--text-base', '--text-lg', '--shadow-xs', '--shadow-sm', '--shadow-md', '--radius-md', '--radius-lg'];

const bridgeCases = tailwindLibraries.filter((lib) => lib.tailwind!.bridge).map((lib) => [lib.id, lib] as const);

describe.each(bridgeCases)('shadcn bridge of library "%s"', (_id, lib) => {
  const css = stripComments(read(libraryFile(lib, lib.tailwind!.bridge!)), 'css');
  const variableBlock = /(?:^|\})\s*:root[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const variables = new Map([...variableBlock.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const theme = new Map(themeDeclarations(css));

  it('defines every shadcn variable, each as exactly one canonical token', () => {
    expect([...variables.keys()].sort()).toEqual([...SHADCN_VARIABLES].sort());
    const bad = [...variables].filter(([, value]) => !/^var\(--ds-[\w-]+\)$/.test(value) || !isTokenBacked(value));
    expect(bad).toEqual([]);
  });

  it('maps shadcn utility names to tokens, colours to the same token as the matching variable', () => {
    const colours = SHADCN_VARIABLES.filter((name) => name !== 'radius');
    expect(colours.map((name) => [name, theme.get(`--color-${name}`)])).toEqual(colours.map((name) => [name, variables.get(name)]));
    expect(SHADCN_THEME_NAMES.filter((name) => !theme.has(name))).toEqual([]);
    expect([...theme].filter(([, value]) => !isTokenBacked(value))).toEqual([]);
  });

  it('shadcn type, shadow and font utilities resolve to canonical tokens', async () => {
    const design = await tailwindDesignSystem(lib);
    const [sm, shadow, mono] = design.candidatesToCss(['text-sm', 'shadow-sm', 'font-mono']);
    expect(sm).toContain('var(--ds-font-size-200)');
    expect(shadow).toContain('var(--ds-shadow-2)');
    expect(mono).toContain('var(--ds-font-family-monospace)');
  });
});

// ---------------------------------------------------------------------------
// Radix ban (Base UI only)
// ---------------------------------------------------------------------------

const RADIX = /(?:^|['"/])(?:@radix-ui\/[\w-]+|radix-ui)(?=['"/])/;

describe('no Radix anywhere (Base UI only)', () => {
  it('detector matches Radix package names and imports', () => {
    expect(RADIX.test("import * as Dialog from '@radix-ui/react-dialog';")).toBe(true);
    expect(RADIX.test("import { Dialog } from 'radix-ui';")).toBe(true);
    expect(RADIX.test('"@radix-ui/react-slot": "^1.0.0"')).toBe(true);
    expect(RADIX.test("import { Button } from '@base-ui/react/button';")).toBe(false);
  });

  it('no package or app depends on or imports Radix', () => {
    const manifests = ['packages', 'apps'].flatMap((group) =>
      readdirSync(join(repoRoot, group)).map((name) => join(repoRoot, group, name, 'package.json')),
    );
    const sources = sourceRoots().flatMap((root) => walk(root, [...SCRIPT_EXTS, '.mjs', '.css']));
    const hits = [...manifests, ...sources].filter((file) => RADIX.test(read(file))).map(rel);
    expect(hits).toEqual([]);
  });
});

