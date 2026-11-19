/**
 * Token pipeline:
 *   sources/<theme>.tokens.json (vendor vocabulary, DTCG)
 *     → adapter → build/canonical/<theme>.tokens.json (canonical DTCG, validated)
 *     → Style Dictionary → dist/css/<theme>.css + dist/json/themes/<theme>.json
 *   tenants/<tenant>.tokens.json (partial canonical DTCG)
 *     → Style Dictionary → dist/css/tenant-<tenant>.css + dist/json/tenants/<tenant>.json
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import StyleDictionary from 'style-dictionary';
import {
  assertPartialCanonical,
  canonicalToDtcg,
  flattenDtcg,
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

  for (const { id, source, adapter } of themeSources) {
    const canonical = adapter(await readJson(source));
    const canonicalFile = join(buildDir, 'canonical', `${id}.tokens.json`);
    await writeJson(canonicalFile, canonicalToDtcg(canonical));
    const selector = id === 'default' ? `:root, [data-ds-theme="${id}"]` : `[data-ds-theme="${id}"]`;
    await runStyleDictionary(canonicalFile, `${id}.css`, `themes/${id}.json`, selector);
    console.log(`theme  ${id.padEnd(10)} ${Object.keys(canonical).length} canonical tokens`);
  }

  for (const { id, source } of tenantSources) {
    const flat = Object.fromEntries(Object.entries(flattenDtcg(await readJson(source))).map(([k, v]) => [k, String(v)]));
    assertPartialCanonical(flat, `tenant ${id}`);
    const canonicalFile = join(buildDir, 'tenants', `${id}.tokens.json`);
    await writeJson(canonicalFile, canonicalToDtcg(flat));
    if (Object.keys(flat).length === 0) {
      // Style Dictionary has nothing to emit for an empty tenant; write empty outputs directly.
      await writeJson(join(distDir, 'json', 'tenants', `${id}.json`), {});
      await mkdir(join(distDir, 'css'), { recursive: true });
      await writeFile(join(distDir, 'css', `tenant-${id}.css`), `/* tenant ${id}: no overrides */\n`);
    } else {
      await runStyleDictionary(canonicalFile, `tenant-${id}.css`, `tenants/${id}.json`, `[data-ds-tenant="${id}"]`);
    }
    console.log(`tenant ${id.padEnd(10)} ${Object.keys(flat).length} overrides`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
