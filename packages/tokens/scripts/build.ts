/**
 * Token pipeline, run once per colour mode (light, dark):
 *   sources/<theme>/base.tokens.json + <mode>.tokens.json (vendor vocabulary, DTCG)
 *     → adapter → build/canonical/<theme>.<mode>.tokens.json (canonical DTCG, validated)
 *     → Style Dictionary → dist/css/<theme>.<mode>.css + dist/json/themes/<theme>.<mode>.json
 *   tenants/<tenant>/<mode>.tokens.json (partial canonical DTCG)
 *     → Style Dictionary → dist/css/tenant-<tenant>.<mode>.css + dist/json/tenants/<tenant>.<mode>.json
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import StyleDictionary from 'style-dictionary';
import { colorModes } from '../src/canonical.ts';
import {
  assertPartialCanonical,
  canonicalToDtcg,
  flattenDtcg,
  mergeDtcg,
  tenantSources,
  themeSources,
  type DtcgTree,
} from '../src/adapters/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = join(root, 'build');
const distDir = join(root, 'dist');

const readJson = async (rel: string) => JSON.parse(await readFile(join(root, rel), 'utf8')) as DtcgTree;
const writeJson = async (abs: string, data: unknown) => {
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, `${JSON.stringify(data, null, 2)}\n`);
};

// Canonical names map 1:1 to CSS vars: color.brand.background → --ds-color-brand-background
StyleDictionary.registerTransform({
  name: 'name/ds-canonical',
  type: 'name',
  transform: (token) => `ds-${token.path.join('-')}`,
});

// Flat { 'color.brand.background': '#0F6CBD' } consumed by the runtime engine and inspector.
StyleDictionary.registerFormat({
  name: 'json/canonical-flat',
  format: ({ dictionary }) => {
    const flat: Record<string, string> = {};
    for (const token of dictionary.allTokens) {
      flat[token.path.join('.')] = String(token.$value ?? token.value);
    }
    return `${JSON.stringify(flat, null, 2)}\n`;
  },
});

async function runStyleDictionary(sourceFile: string, cssFile: string, jsonFile: string, selector: string) {
  const sd = new StyleDictionary({
    source: [sourceFile],
    usesDtcg: true,
    log: { verbosity: 'silent', warnings: 'disabled' },
    platforms: {
      css: {
        transforms: ['name/ds-canonical'],
        buildPath: `${join(distDir, 'css')}/`,
        files: [{ destination: cssFile, format: 'css/variables', options: { selector, outputReferences: false } }],
      },
      json: {
        transforms: ['name/ds-canonical'],
        buildPath: `${join(distDir, 'json')}/`,
        files: [{ destination: jsonFile, format: 'json/canonical-flat' }],
      },
    },
  });
  await sd.buildAllPlatforms();
}

async function main() {
  await rm(buildDir, { recursive: true, force: true });
  await rm(distDir, { recursive: true, force: true });

  for (const { id, dir, adapter } of themeSources) {
    const base = await readJson(`${dir}/base.tokens.json`);
    for (const mode of colorModes) {
      const canonical = adapter(mergeDtcg(base, await readJson(`${dir}/${mode}.tokens.json`)));
      const canonicalFile = join(buildDir, 'canonical', `${id}.${mode}.tokens.json`);
      await writeJson(canonicalFile, canonicalToDtcg(canonical));
      const scoped = `[data-ds-theme="${id}"][data-ds-mode="${mode}"]`;
      const selector = id === 'default' && mode === 'light' ? `:root, ${scoped}` : scoped;
      await runStyleDictionary(canonicalFile, `${id}.${mode}.css`, `themes/${id}.${mode}.json`, selector);
      console.log(`theme  ${`${id}.${mode}`.padEnd(16)} ${Object.keys(canonical).length} canonical tokens`);
    }
  }

  for (const { id, dir } of tenantSources) {
    for (const mode of colorModes) {
      const tree = await readJson(`${dir}/${mode}.tokens.json`);
      const flat = Object.fromEntries(Object.entries(flattenDtcg(tree)).map(([k, v]) => [k, String(v)]));
      assertPartialCanonical(flat, `tenant ${id}.${mode}`);
      const canonicalFile = join(buildDir, 'tenants', `${id}.${mode}.tokens.json`);
      await writeJson(canonicalFile, canonicalToDtcg(flat));
      const name = `${id}.${mode}`;
      if (Object.keys(flat).length === 0) {
        // Style Dictionary has nothing to emit for an empty tenant; write empty outputs directly.
        await writeJson(join(distDir, 'json', 'tenants', `${name}.json`), {});
        await mkdir(join(distDir, 'css'), { recursive: true });
        await writeFile(join(distDir, 'css', `tenant-${name}.css`), `/* tenant ${name}: no overrides */\n`);
      } else {
        const selector = `[data-ds-tenant="${id}"][data-ds-mode="${mode}"]`;
        await runStyleDictionary(canonicalFile, `tenant-${name}.css`, `tenants/${name}.json`, selector);
      }
      console.log(`tenant ${name.padEnd(16)} ${Object.keys(flat).length} overrides`);
    }
  }

  // all.css: every theme × mode, then tenants (same selector specificity, so tenants
  // win by source order). Lets an app paint the right tokens from data-ds-* attributes
  // set by a pre-paint script, before the runtime engine boots.
  const cssFiles = [
    ...themeSources.flatMap(({ id }) => colorModes.map((m) => `${id}.${m}.css`)),
    ...tenantSources.flatMap(({ id }) => colorModes.map((m) => `tenant-${id}.${m}.css`)),
  ];
  const parts = await Promise.all(cssFiles.map((f) => readFile(join(distDir, 'css', f), 'utf8')));
  await writeFile(join(distDir, 'css', 'all.css'), parts.join('\n'));
  console.log(`css    all.css          ${cssFiles.length} files bundled`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
