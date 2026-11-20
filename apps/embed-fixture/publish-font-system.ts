/**
 * Publishes the `fontdemo` system (`./font-system`) for our origin to serve:
 * assembled with `@ds/tokens/compile` (what the token compiler emits through)
 * into a filesystem store, like a Studio publish. The token compiler itself
 * can't be loaded from a Vite config (a dependency ships extensionless ESM
 * imports). Separate from the constants because `@ds/tokens/catalog` imports
 * JSON, which the e2e tests (which only need the constants) can't load.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { findSystem } from '@ds/tokens/catalog';
import { artifactsFor, assembleSystem, modeRecord } from '@ds/tokens/compile';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { FONT_FAMILY, FONT_SYSTEM, FONT_SYSTEM_VERSION, fontFile, fontPath, GENERATED_ROOT } from './font-system';

/** Assembles and publishes `fontdemo` into `GENERATED_ROOT/ds`, and its font into `GENERATED_ROOT/fonts`. */
export async function publishFontSystem(): Promise<void> {
  rmSync(GENERATED_ROOT, { recursive: true, force: true });
  mkdirSync(`${GENERATED_ROOT}fonts/${FONT_SYSTEM}`, { recursive: true });
  writeFileSync(`${GENERATED_ROOT}${fontPath().slice(1)}`, fontFile());
  const fluent2 = findSystem('fluent2')!;
  const authored = { 'font.family.base': `'${FONT_FAMILY}', system-ui, sans-serif` };
  const layers = modeRecord((mode) => ({ authored, base: fluent2.tokens[mode] }));
  const system = assembleSystem(
    { id: FONT_SYSTEM, label: 'Font demo', version: FONT_SYSTEM_VERSION, extends: 'fluent2', fonts: [{ family: FONT_FAMILY, src: fontPath(), display: 'swap' }] },
    layers,
    { kind: 'extends', preset: 'fluent2' },
  );
  const store = new FsDesignSystemStore(`${GENERATED_ROOT}ds`);
  await store.publishVersion(FONT_SYSTEM, FONT_SYSTEM_VERSION, await artifactsFor(system));
  await store.setCurrent(FONT_SYSTEM, FONT_SYSTEM_VERSION);
}
