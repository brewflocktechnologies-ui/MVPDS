/**
 * Static design-system build (presets + fixture tenants), in the frozen format.
 *
 *   sources/<preset>/base.tokens.json + <mode>.tokens.json   vendor vocabulary, DTCG
 *     → adapter map → derive rules → complete canonical set per mode
 *   tenants/<tenant>/<mode>.tokens.json                      partial canonical overrides
 *     → compiled over every preset → design system `<tenant>--<preset>`
 *
 * Each design system is published through the DesignSystemStore into
 * dist/ds/<id>/<version>/{tokens.css,tokens.json,manifest.json} (+ current.json).
 * Style Dictionary formats the CSS in memory (no temp files).
 * Also emitted: dist/css/all.css (every system, for no-flash boot) and
 * dist/systems.json (the built-in catalog imported by `@ds/tokens`).
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import StyleDictionary from 'style-dictionary';
import type { DesignTokens } from 'style-dictionary/types';
import {
  canonicalTokenNames,
  canonicalVersion,
  colorModes,
  type CanonicalTokenMap,
  type CanonicalTokenName,
  type ColorMode,
} from '../src/canonical.ts';
import { deriveMissing } from '../src/derive.ts';
import { FsDesignSystemStore } from '../src/store-fs.ts';
import { fixtureSystemId, systemSelector, systemWithoutModeSelector, type DesignSystem, type TokenOrigin } from '../src/system.ts';
import {
  assertCompleteCanonical,
  assertPartialCanonical,
  canonicalToDtcg,
  flattenDtcg,
  mergeDtcg,
  orderCanonical,
  tenantSources,
  themeSources,
  type DtcgTree,
} from '../src/adapters/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string };

const readJson = async (rel: string) => JSON.parse(await readFile(join(root, rel), 'utf8')) as DtcgTree;
const flatStrings = (tree: DtcgTree) =>
  Object.fromEntries(Object.entries(flattenDtcg(tree)).map(([k, v]) => [k, String(v)]));

// Canonical names map 1:1 to CSS vars: color.brand.background → --ds-color-brand-background
StyleDictionary.registerTransform({
  name: 'name/ds-canonical',
  type: 'name',
  transform: (token) => `ds-${token.path.join('-')}`,
});

async function formatCss(tokens: CanonicalTokenMap, selector: string): Promise<string> {
  const sd = new StyleDictionary({
    tokens: canonicalToDtcg(tokens, { descriptions: false }) as DesignTokens,
    usesDtcg: true,
    log: { verbosity: 'silent', warnings: 'disabled' },
    platforms: {
      css: {
        transforms: ['name/ds-canonical'],
        files: [{ destination: 'tokens.css', format: 'css/variables', options: { selector, outputReferences: false, showFileHeader: false } }],
      },
    },
  });
  const [file] = await sd.formatPlatform('css');
  return String(file.output);
}

/**
 * Precedence: authored > base (the `extends` preset) > derived. Derive rules only fill
 * tokens that neither the system nor its base provides, so authoring one token never
 * silently rewrites a value the base set deliberately (e.g. Fluent's radius.surface).
 * Presets have no base: every value is authored by the vendor source or derived.
 */
function compileMode(authored: Record<string, string>, base: CanonicalTokenMap | undefined, label: string) {
  assertPartialCanonical(authored, label);
  const { tokens: merged, derived } = deriveMissing({ ...base, ...authored });
  const tokens = orderCanonical(merged as Record<string, string>);
  assertCompleteCanonical(tokens, label);
  const derivedSet = new Set<string>(derived);
  const origins = Object.fromEntries(
    canonicalTokenNames.map((n): [CanonicalTokenName, TokenOrigin] => [
      n,
      n in authored ? 'authored' : derivedSet.has(n) ? 'derived' : 'base',
    ]),
  ) as Record<CanonicalTokenName, TokenOrigin>;
  return { tokens, origins };
}

async function artifactsFor(system: DesignSystem) {
  const { id } = system.manifest;
  const noMode = systemWithoutModeSelector(id);
  const { light, dark } = system.tokens;
  // Light also covers an element with no data-ds-mode (OS light, or no JS); the platform
  // default also paints :root so an unattributed page is still themed.
  const lightSelector = [...(id === 'default' ? [':root'] : []), systemSelector(id, 'light'), noMode].join(', ');
  const css = [
    await formatCss(light, lightSelector),
    await formatCss(dark, systemSelector(id, 'dark')),
    `@media (prefers-color-scheme: dark) {\n${await formatCss(dark, noMode)}}\n`,
  ];
  return {
    'tokens.css': css.join('\n'),
    'tokens.json': `${JSON.stringify(system.tokens, null, 2)}\n`,
    'manifest.json': `${JSON.stringify(system.manifest, null, 2)}\n`,
  };
}

async function main() {
  await rm(join(root, 'build'), { recursive: true, force: true });
  await rm(distDir, { recursive: true, force: true });
  const store = new FsDesignSystemStore(join(distDir, 'ds'));
  const systems: DesignSystem[] = [];

  const modeRecord = <T>(make: (mode: ColorMode) => T) =>
    Object.fromEntries(colorModes.map((m) => [m, make(m)])) as Record<ColorMode, T>;

  const presets = new Map<string, DesignSystem>();
  for (const preset of themeSources) {
    const base = await readJson(`${preset.dir}/base.tokens.json`);
    const modes = await Promise.all(
      colorModes.map(async (mode) =>
        compileMode(preset.map(mergeDtcg(base, await readJson(`${preset.dir}/${mode}.tokens.json`))), undefined, `${preset.id}.${mode}`),
      ),
    );
    const byMode = modeRecord((m) => modes[colorModes.indexOf(m)]);
    const system: DesignSystem = {
      manifest: {
        id: preset.id,
        label: preset.label,
        version,
        canonicalVersion,
        modes: [...colorModes],
        origins: modeRecord((m) => byMode[m].origins),
      },
      tokens: modeRecord((m) => byMode[m].tokens as CanonicalTokenMap),
    };
    presets.set(preset.id, system);
    systems.push(system);
  }

  for (const tenant of tenantSources) {
    const overrides = modeRecord(() => ({}) as Record<string, string>);
    for (const mode of colorModes) Object.assign(overrides[mode], flatStrings(await readJson(`${tenant.dir}/${mode}.tokens.json`)));
    if (Object.values(overrides).every((o) => Object.keys(o).length === 0)) continue; // platform = the presets themselves
    for (const preset of presets.values()) {
      const id = fixtureSystemId(tenant.id, preset.manifest.id);
      const byMode = modeRecord((m) => compileMode(overrides[m], preset.tokens[m], `${id}.${m}`));
      systems.push({
        manifest: {
          id,
          label: `${tenant.name} on ${preset.manifest.label}`,
          version,
          canonicalVersion,
          extends: preset.manifest.id,
          modes: [...colorModes],
          origins: modeRecord((m) => byMode[m].origins),
        },
        tokens: modeRecord((m) => byMode[m].tokens as CanonicalTokenMap),
      });
    }
  }

  const allCss: string[] = [];
  for (const system of systems) {
    const artifacts = await artifactsFor(system);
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
