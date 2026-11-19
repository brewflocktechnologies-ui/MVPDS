/**
 * Static design-system build (presets + fixture tenants), in the frozen format.
 *
 *   sources/<preset>/base.tokens.json + <mode>.tokens.json   vendor vocabulary, DTCG
 *     → adapter map → derive rules → complete canonical set per mode
 *   tenants/<tenant>/<mode>.tokens.json                      partial canonical overrides
 *     → compiled over every preset → design system `<tenant>--<preset>`
 *
 * Compilation and emission live in `@ds/tokens/compile` (shared with
 * `@ds/token-compiler`); this script only reads sources and orchestrates.
 * These sources are repo-owned and trusted: they get built-in privileges (vendor
 * contrast exceptions, `:root` for `default`) and skip the compiler's sanitizer and
 * generators. `@ds/token-compiler` (which depends on this package, so cannot be
 * called from here) proves parity: its trusted `compileBuiltIn` path compiles the
 * same sources to byte-identical artifacts, presets and fixture tenants alike.
 * Each design system is published through the DesignSystemStore into
 * dist/ds/<id>/<version>/{tokens.css,tokens.json,manifest.json} (+ current.json).
 * Also emitted: dist/css/all.css (every system, for no-flash boot) and
 * dist/systems.json (the built-in catalog imported by `@ds/tokens`).
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalTokenNames, canonicalVersion, colorModes } from '../src/canonical.ts';
import { artifactsFor, assembleSystem, builtInPrivileges, modeRecord } from '../src/compile.ts';
import { FsDesignSystemStore } from '../src/store-fs.ts';
import { fixtureSystemId, type DesignSystem } from '../src/system.ts';
import { flattenDtcg, mergeDtcg, tenantSources, themeSources, type DtcgTree } from '../src/adapters/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string };

const readJson = async (rel: string) => JSON.parse(await readFile(join(root, rel), 'utf8')) as DtcgTree;
const flatStrings = (tree: DtcgTree) =>
  Object.fromEntries(Object.entries(flattenDtcg(tree)).map(([k, v]) => [k, String(v)]));

async function compilePresets(): Promise<DesignSystem[]> {
  const presets: DesignSystem[] = [];
  for (const preset of themeSources) {
    const base = await readJson(`${preset.dir}/base.tokens.json`);
    const modeTrees = await Promise.all(colorModes.map((mode) => readJson(`${preset.dir}/${mode}.tokens.json`)));
    const layers = modeRecord((m) => ({ authored: preset.map(mergeDtcg(base, modeTrees[colorModes.indexOf(m)])) }));
    presets.push(assembleSystem({ id: preset.id, label: preset.label, version }, layers, builtInPrivileges(preset.id).trust));
  }
  return presets;
}

async function compileFixtureTenants(presets: DesignSystem[]): Promise<DesignSystem[]> {
  const systems: DesignSystem[] = [];
  for (const tenant of tenantSources) {
    const overrides = modeRecord(() => ({}) as Record<string, string>);
    for (const mode of colorModes) Object.assign(overrides[mode], flatStrings(await readJson(`${tenant.dir}/${mode}.tokens.json`)));
    if (Object.values(overrides).every((o) => Object.keys(o).length === 0)) continue; // platform = the presets themselves
    for (const preset of presets) {
      const { id: presetId, label: presetLabel } = preset.manifest;
      const meta = { id: fixtureSystemId(tenant.id, presetId), label: `${tenant.name} on ${presetLabel}`, version, extends: presetId };
      const layers = modeRecord((m) => ({ authored: overrides[m], base: preset.tokens[m] }));
      systems.push(assembleSystem(meta, layers, builtInPrivileges(meta.id, presetId).trust));
    }
  }
  return systems;
}

async function main() {
  await rm(join(root, 'build'), { recursive: true, force: true });
  await rm(distDir, { recursive: true, force: true });
  const store = new FsDesignSystemStore(join(distDir, 'ds'));
  const presets = await compilePresets();
  const systems = [...presets, ...(await compileFixtureTenants(presets))];

  const allCss: string[] = [];
  for (const system of systems) {
    const artifacts = await artifactsFor(system, builtInPrivileges(system.manifest.id, system.manifest.extends));
    await store.publishVersion(system.manifest.id, version, artifacts);
    await store.setCurrent(system.manifest.id, version);
    allCss.push(artifacts['tokens.css']);
    console.log(`system ${system.manifest.id.padEnd(20)} ${canonicalTokenNames.length} tokens × ${colorModes.length} modes`);
  }

  await mkdir(join(distDir, 'css'), { recursive: true });
  await writeFile(join(distDir, 'css', 'all.css'), allCss.join('\n'));
  await writeFile(join(distDir, 'systems.json'), `${JSON.stringify({ canonicalVersion, systems }, null, 2)}\n`);
  console.log(`css    all.css              ${systems.length} design systems bundled`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
