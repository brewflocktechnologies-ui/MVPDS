/**
 * Publishes the fixture's design systems for our origin to serve: `fontdemo` (`./font-system`),
 * and `acme` and `globex` (Default with a brand colour each, what a tenant's first Studio publish yields):
 * assembled with `@ds/tokens/compile` (what the token compiler emits through)
 * into a filesystem store, like a Studio publish. The token compiler itself
 * can't be loaded from a Vite config (a dependency ships extensionless ESM
 * imports). Separate from the constants because `@ds/tokens/catalog` imports
 * JSON, which the e2e tests (which only need the constants) can't load.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { findSystem } from '@ds/tokens/catalog';
import { artifactsFor, assembleSystem, baseLayer, modeRecord } from '@ds/tokens/compile';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { FONT_FAMILY, FONT_SYSTEM, FONT_SYSTEM_VERSION, fontFile, fontPath, GENERATED_ROOT } from './font-system';

/** The fixture tenants' own systems: Default with their brand colour authored (light and dark). */
export const BRAND_SYSTEMS = { acme: '#C2410C', globex: '#BE185D' } as const;
export const BRAND_SYSTEM_VERSION = '1.0.0';

/** Assembles and publishes `fontdemo`, `acme` and `globex` into `GENERATED_ROOT/ds`, and its font into `GENERATED_ROOT/fonts`. */
export async function publishFontSystem(): Promise<void> {
  rmSync(GENERATED_ROOT, { recursive: true, force: true });
  mkdirSync(`${GENERATED_ROOT}fonts/${FONT_SYSTEM}`, { recursive: true });
  writeFileSync(`${GENERATED_ROOT}${fontPath().slice(1)}`, fontFile());
  const base = findSystem('default')!;
  const authored = { 'font.family.base': `'${FONT_FAMILY}', system-ui, sans-serif` };
  // `baseLayer`: what Default derived re-derives from each system's own values (as a Studio publish does).
  const layers = modeRecord((mode) => ({ authored, base: baseLayer(base, mode) }));
  const system = assembleSystem(
    { id: FONT_SYSTEM, label: 'Font demo', version: FONT_SYSTEM_VERSION, extends: 'default', fonts: [{ family: FONT_FAMILY, src: fontPath(), display: 'swap' }] },
    layers,
    { kind: 'extends', preset: 'default' },
  );
  const store = new FsDesignSystemStore(`${GENERATED_ROOT}ds`);
  await store.publishVersion(FONT_SYSTEM, FONT_SYSTEM_VERSION, await artifactsFor(system));
  await store.setCurrent(FONT_SYSTEM, FONT_SYSTEM_VERSION);
  for (const [id, brand] of Object.entries(BRAND_SYSTEMS)) {
    const brandLayers = modeRecord((mode) => ({ authored: { 'color.brand.background': brand }, base: baseLayer(base, mode) }));
    const branded = assembleSystem(
      { id, label: id, version: BRAND_SYSTEM_VERSION, extends: 'default' },
      brandLayers,
      { kind: 'extends', preset: 'default' },
    );
    await store.publishVersion(id, BRAND_SYSTEM_VERSION, await artifactsFor(branded));
    await store.setCurrent(id, BRAND_SYSTEM_VERSION);
  }
}
