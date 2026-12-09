/** Tailwind helpers: compile a library's class names against its token theme. */
import { dirname } from 'node:path';
import { __unstable__loadDesignSystem as loadDesignSystem, compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import type { ComponentLibrary } from '../src/libraries';
import { libraryFile, libraryRoot, read } from './scan';

/** Class-name candidates Tailwind's own scanner extracts from a source file. */
export function candidatesIn(file: string): string[] {
  const extension = file.slice(file.lastIndexOf('.') + 1);
  const found = new Scanner({}).getCandidatesWithPositions({ content: read(file), extension });
  return [...new Set(found.map((c) => c.candidate))];
}

/**
 * A fresh compiler for the library's Tailwind entry. Fresh on purpose: `build()`
 * accumulates candidates across calls, which would leak one component's
 * utilities into the next component's check.
 */
export function tailwindCompiler(lib: ComponentLibrary) {
  if (!lib.tailwind) throw new Error(`Library "${lib.id}" is not styled with Tailwind`);
  const entry = libraryFile(lib, lib.tailwind.stylesheet);
  return compile(read(entry), { base: dirname(entry), onDependency: () => {} });
}

export type TailwindDesignSystem = Awaited<ReturnType<typeof loadDesignSystem>>;
const designSystems = new Map<string, Promise<TailwindDesignSystem>>();

/**
 * Tailwind's view of everything a consumer of the library can use: its stylesheet
 * plus the shadcn bridge, and `appUtilities` (an app's own `@utility` rules, for its
 * class names). Read-only (parse / candidatesToCss), so it is shared.
 */
export function tailwindDesignSystem(lib: ComponentLibrary, appUtilities = ''): Promise<TailwindDesignSystem> {
  if (!lib.tailwind) throw new Error(`Library "${lib.id}" is not styled with Tailwind`);
  const { stylesheet, bridge } = lib.tailwind;
  const key = `${lib.id}\n${appUtilities}`;
  let design = designSystems.get(key);
  if (!design) {
    const entry = [...[stylesheet, bridge].filter(Boolean).map((f) => `@import "./${f}";`), appUtilities].join('\n');
    design = loadDesignSystem(entry, { base: libraryRoot(lib) });
    designSystems.set(key, design);
  }
  return design;
}

/** Body of the first `@layer <name> { … }` block in compiled CSS ('' when absent). */
export function layer(css: string, name: string): string {
  const start = css.indexOf(`@layer ${name} {`);
  if (start === -1) return '';
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`Unbalanced @layer ${name}`);
}

/**
 * The utility CSS Tailwind generates for the classes used in `files`: exactly
 * what those components put on the page (no preflight, no base layer).
 */
export async function utilitiesFor(lib: ComponentLibrary, files: string[]): Promise<string> {
  const compiler = await tailwindCompiler(lib);
  return layer(compiler.build(files.flatMap(candidatesIn)), 'utilities');
}
