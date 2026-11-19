/** Shared test setup: a Studio on real filesystem stores in a temp dir, and the fixtures the e2e suite uses too. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { presetList } from '@ds/tokens';
import { builtInSystems } from '@ds/tokens/catalog';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { FsFontStore } from '../src/server/studio/fonts';
import { FsStudioRepository } from '../src/server/studio/fs-repository';
import { createStudio } from '../src/server/studio/studio';
import { createTenantRegistry, seedTenants, type Tenant } from '../src/tenants';

export const presets = builtInSystems.filter((s) => presetList.some((p) => p.id === s.manifest.id));

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
export const fixture = (name: string) => readFileSync(join(fixtures, name), 'utf8');
export const figmaLight = () => JSON.parse(fixture('figma-light.tokens.json')) as Record<string, unknown>;
export const figmaDark = () => JSON.parse(fixture('figma-dark.tokens.json')) as Record<string, unknown>;

/** The mapping a user makes for the Figma fixture's non-canonical tokens. */
export const figmaMapping = {
  'brand.text-link': 'color.brand.foreground',
  'brand.outline': 'color.brand.stroke',
  'shape.button-radius': 'radius.control',
};

/** A minimal file that passes WOFF2 validation: the `wOF2` signature and a matching length field. */
export function woff2Bytes(size = 64): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  bytes.set([0x77, 0x4f, 0x46, 0x32]);
  new DataView(bytes.buffer).setUint32(8, size);
  return bytes;
}

export const initech: Tenant = { id: 'initech', host: 'initech.localhost', systemId: 'default', name: 'Initech' };

export function tempStudio() {
  const dir = mkdtempSync(join(tmpdir(), 'ds-studio-'));
  const store = new FsDesignSystemStore(join(dir, 'ds'));
  const repository = new FsStudioRepository(join(dir, 'studio'));
  const fonts = new FsFontStore(join(dir, 'ds', 'fonts'));
  const tenants = createTenantRegistry({ seed: seedTenants, load: () => repository.listTenants(), ttlMs: 0 });
  const changed: string[] = [];
  let clock = Date.parse('2026-11-20T10:00:00Z');
  const studio = createStudio({
    store,
    repository,
    fonts,
    presets,
    tenants,
    onCurrentChanged: (id) => changed.push(id),
    now: () => new Date((clock += 1000)),
  });
  return { dir, store, repository, fonts, tenants, studio, changed, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
