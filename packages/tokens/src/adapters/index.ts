import type { CanonicalTokenMap } from '../canonical';
import type { DtcgTree } from './dtcg';
import { fluent2Adapter, fluent2Map } from './fluent2';
import { identityAdapter, identityMap } from './identity';
import { material3Adapter, material3Map } from './material3';

export type Adapter = (source: DtcgTree) => CanonicalTokenMap;
/** The part of an adapter that maps vendor values; derivable tokens may be omitted. */
export type AdapterMap = (source: DtcgTree) => Record<string, string>;

/**
 * External theme → adapter → canonical. Each preset directory holds
 * `base.tokens.json` (mode-independent) plus `light.tokens.json` / `dark.tokens.json`;
 * the build merges base + mode, runs the adapter map once per mode, then fills
 * derivable gaps. Each preset also exports a complete `…Adapter` for direct use.
 * Add Carbon, Primer… here (see ROADMAP.md).
 */
export const themeSources: { id: string; label: string; dir: string; map: AdapterMap }[] = [
  { id: 'default', label: 'Default', dir: 'sources/default', map: identityMap },
  { id: 'material3', label: 'Material 3', dir: 'sources/material3', map: material3Map },
  { id: 'fluent2', label: 'Fluent 2', dir: 'sources/fluent2', map: fluent2Map },
];

/**
 * Fixture tenants: partial canonical overrides per mode (`light.tokens.json`,
 * `dark.tokens.json`). The build compiles each one over every preset into a
 * complete design system `<tenant>--<preset>`. `platform` has no overrides, so
 * platform over a preset IS the preset.
 */
export const tenantSources: { id: string; name: string; dir: string }[] = [
  { id: 'platform', name: 'Platform', dir: 'tenants/platform' },
  { id: 'acme', name: 'Acme Corp', dir: 'tenants/acme' },
  { id: 'globex', name: 'Globex', dir: 'tenants/globex' },
];

export { fluent2Adapter, fluent2Map, identityAdapter, identityMap, material3Adapter, material3Map };
export * from './dtcg';
