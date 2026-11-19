/** File-system helpers shared by the conformance suites. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ComponentLibrary } from '../src/libraries';

const here = fileURLToPath(new URL('.', import.meta.url));
export const repoRoot = resolve(here, '../../..');

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'storybook-static', 'coverage', '.turbo', '.next']);

export function walk(dir: string, exts: string[]): string[] {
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

export function read(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

export const abs = (repoRelative: string) => join(repoRoot, ...repoRelative.split('/'));
export const rel = (file: string) => relative(repoRoot, file).split(sep).join('/');
export const isTest = (file: string) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
export const isStory = (file: string) => /\.stories\.[cm]?[jt]sx?$/.test(file);

/** `<group>/*\/src` directories that exist on disk. */
function srcDirs(group: 'packages' | 'apps'): string[] {
  const groupDir = join(repoRoot, group);
  if (!existsSync(groupDir)) return [];
  const roots: string[] = [];
  for (const name of readdirSync(groupDir)) {
    const src = join(groupDir, name, 'src');
    try {
      if (statSync(src).isDirectory()) roots.push(src);
    } catch {
      // no src (or it vanished mid-scan)
    }
  }
  return roots;
}

/** Every `src` directory under packages/* and apps/*. */
export const sourceRoots = (): string[] => [...srcDirs('packages'), ...srcDirs('apps')];

/** Every `apps/*\/src` directory, whatever the apps are called. */
export const appSourceRoots = (): string[] => srcDirs('apps');

/** Script sources the class and style rules read (components, pages, stories, MDX docs). */
export const SCRIPT_EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mdx'];

/**
 * `apps/*\/src` directories whose own class names are Tailwind utilities: some
 * CSS file there imports Tailwind or a library's Tailwind stylesheet. (The lab
 * loads `@ds/react/styles.css` from JS and styles itself with plain CSS classes.)
 */
export const tailwindAppRoots = (): string[] =>
  appSourceRoots().filter((root) =>
    walk(root, ['.css']).some((f) => /@import\s+["'](?:tailwindcss|@ds\/[\w-]+\/styles\.css)["']/.test(read(f))),
  );

export const libraryRoot = (lib: ComponentLibrary) => abs(lib.root);
export const libraryFile = (lib: ComponentLibrary, path: string) => abs(`${lib.root}/${path}`);

/** Remove comments while keeping line structure (so reported line numbers stay right). */
export function stripComments(source: string, kind: 'css' | 'ts'): string {
  const blanked = (m: string) => m.replace(/[^\n]/g, ' ');
  let out = source.replace(/\/\*[\s\S]*?\*\//g, blanked);
  if (kind === 'ts') {
    // Line comments: `//` not preceded by `:` (keeps URLs like https://...).
    out = out.replace(/(^|[^:\\])\/\/[^\n]*/g, (m, lead: string) => lead + blanked(m.slice(lead.length)));
  }
  return out;
}

export const kindOf = (file: string): 'css' | 'ts' => (file.endsWith('.css') ? 'css' : 'ts');
