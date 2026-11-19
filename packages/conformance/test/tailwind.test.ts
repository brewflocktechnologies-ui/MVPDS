/**
 * Tailwind and shadcn rules (proposal 001 §4, §6):
 *  - the token theme compiles as claimed (`h-9` → `calc(var(--ds-size-unit) * 9)`);
 *  - core sources use only token utilities: no arbitrary values or properties,
 *    no colour opacity modifiers, no default-palette classes;
 *  - the theme and the shadcn bridge map only to canonical tokens;
 *  - Radix is banned everywhere (Base UI only, §10.3).
 */
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { __unstable__loadDesignSystem as loadDesignSystem } from '@tailwindcss/node';
import { describe, expect, it } from 'vitest';
import { canonicalTokenNames, cssVarName } from '@ds/tokens/canonical';
import { componentLibraries, type ComponentLibrary } from '../src/libraries';
import { appSourceRoots, isTest, libraryFile, libraryRoot, read, rel, repoRoot, sourceRoots, stripComments, walk } from './scan';
import { candidatesIn, layer, tailwindCompiler } from './tailwind';

const tailwindLibraries = componentLibraries.filter((lib) => lib.tailwind);
const libraryCases = tailwindLibraries.map((lib) => [lib.id, lib] as const);
const canonicalVars = new Set(canonicalTokenNames.map((n) => cssVarName(n)));

it('at least one registered library is styled with Tailwind', () => {
  expect(tailwindLibraries.length).toBeGreaterThan(0);
});

// ---------------------------------------------------------------------------
// Token theme
// ---------------------------------------------------------------------------

/** Declarations (`--name: value`) inside every `@theme … { }` block of a stylesheet. */
function themeDeclarations(css: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const block of css.matchAll(/@theme[^{]*\{([^}]*)\}/g)) {
    for (const m of block[1].matchAll(/(--[\w*-]+)\s*:\s*([^;]+);/g)) out.push([m[1], m[2].trim()]);
  }
  return out;
}

/** True when a value is built only from canonical `var(--ds-…)` references (optionally inside calc()). */
function isTokenBacked(value: string): boolean {
  const vars = [...value.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]);
  const rest = value.replace(/var\(\s*--[\w-]+\s*\)/g, '').replace(/calc\(|\)|[-+*/\s\d.]/g, '');
  return vars.length > 0 && vars.every((v) => canonicalVars.has(v)) && rest === '';
}

describe.each(libraryCases)('token theme of library "%s"', (_id, lib) => {
  const stylesheet = stripComments(read(libraryFile(lib, lib.tailwind!.stylesheet)), 'css');

  it('resets Tailwind defaults and defines only token-backed theme values', () => {
    const declarations = themeDeclarations(stylesheet);
    expect(declarations[0]).toEqual(['--*', 'initial']);
    expect(stylesheet).toMatch(/@theme\s+inline\s*\{/);
    const notTokens = declarations.slice(1).filter(([, value]) => !isTokenBacked(value));
    expect(notTokens).toEqual([]);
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

  it('has no default palette: raw palette classes generate nothing', async () => {
    const compiler = await tailwindCompiler(lib);
    expect(layer(compiler.build(['bg-blue-500', 'text-white', 'border-gray-200', 'shadow-md', 'rounded-lg']), 'utilities')).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Utility hygiene (core: errors)
// ---------------------------------------------------------------------------

const PALETTE =
  /^(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}$|^(?:black|white)$/;

interface Finding {
  file: string;
  candidate: string;
  reason: string;
}

type DesignSystem = Awaited<ReturnType<typeof loadDesignSystem>>;

function utilityFindings(design: DesignSystem, file: string): Finding[] {
  const findings: Finding[] = [];
  for (const raw of candidatesIn(file)) {
    for (const candidate of design.parseCandidate(raw)) {
      const push = (reason: string) => findings.push({ file: rel(file), candidate: raw, reason });
      if (candidate.kind === 'arbitrary') {
        if (design.candidatesToCss([raw])[0]) push('arbitrary property');
        continue;
      }
      if (candidate.kind !== 'functional' || !candidate.value) continue;
      if (candidate.value.kind === 'arbitrary') {
        if (design.candidatesToCss([raw])[0]) push('arbitrary value');
      } else if (PALETTE.test(candidate.value.value)) {
        push('default palette');
      }
      if (candidate.modifier && design.candidatesToCss([raw])[0]?.includes('color-mix(')) push('colour opacity modifier');
    }
  }
  return findings;
}

/** Tailwind sources to police: every Tailwind library, plus every app's src (whatever apps exist). */
function policedFiles(lib: ComponentLibrary): string[] {
  return [libraryRoot(lib), ...appSourceRoots()].flatMap((root) => walk(root, ['.ts', '.tsx'])).filter((f) => !isTest(f));
}

describe.each(libraryCases)('utilities used with library "%s"', (_id, lib) => {
  it('detector catches arbitrary values, opacity modifiers and palette classes', async () => {
    const entry = libraryFile(lib, lib.tailwind!.stylesheet);
    const design = await loadDesignSystem(read(entry), { base: dirname(entry) });
    const probe = (raw: string) =>
      design.parseCandidate(raw).some((c) => {
        if (c.kind === 'arbitrary') return true;
        if (c.kind !== 'functional' || !c.value) return false;
        if (c.value.kind === 'arbitrary' || PALETTE.test(c.value.value)) return true;
        return Boolean(c.modifier && design.candidatesToCss([raw])[0]?.includes('color-mix('));
      });
    for (const bad of ['h-[37px]', 'bg-(--brand)', '[color:red]', 'bg-brand/90', 'text-foreground-1/50', 'bg-blue-500', 'hover:text-white']) {
      expect(probe(bad), bad).toBe(true);
    }
    for (const good of ['h-9', 'bg-brand', 'hover:bg-brand-hover', '[&>svg]:size-em', 'text-300', 'focus-visible:focus-ring']) {
      expect(probe(good), good).toBe(false);
    }
  });

  it('only token utilities: no arbitrary values, colour opacity modifiers or palette classes', async () => {
    const entry = libraryFile(lib, lib.tailwind!.stylesheet);
    const design = await loadDesignSystem(read(entry), { base: dirname(entry) });
    const files = policedFiles(lib);
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap((f) => utilityFindings(design, f))).toEqual([]);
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

const bridgeCases = tailwindLibraries.filter((lib) => lib.tailwind!.bridge).map((lib) => [lib.id, lib] as const);

describe.each(bridgeCases)('shadcn bridge of library "%s"', (_id, lib) => {
  const css = stripComments(read(libraryFile(lib, lib.tailwind!.bridge!)), 'css');
  const variableBlock = /(?:^|\})\s*:root[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const variables = new Map([...variableBlock.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const theme = new Map(themeDeclarations(css));

  it('defines every shadcn variable, each as exactly one canonical token', () => {
    expect([...variables.keys()].sort()).toEqual([...SHADCN_VARIABLES].sort());
    const bad = [...variables].filter(([, value]) => {
      const m = /^var\((--ds-[\w-]+)\)$/.exec(value);
      return !m || !canonicalVars.has(m[1]);
    });
    expect(bad).toEqual([]);
  });

  it('maps shadcn utility names to the same token as the matching variable', () => {
    const colours = SHADCN_VARIABLES.filter((name) => name !== 'radius');
    expect(colours.map((name) => [name, theme.get(`--color-${name}`)])).toEqual(colours.map((name) => [name, variables.get(name)]));
    const radii = [...theme].filter(([name]) => name.startsWith('--radius-'));
    expect(radii.length).toBeGreaterThan(0);
    expect(radii.filter(([, value]) => !isTokenBacked(value))).toEqual([]);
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
    const sources = sourceRoots().flatMap((root) => walk(root, ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.css']));
    const hits = [...manifests, ...sources].filter((file) => RADIX.test(read(file))).map(rel);
    expect(hits).toEqual([]);
  });
});
