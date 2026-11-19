import type { CanonicalTokenMap } from '../canonical';
import type { DtcgTree } from './dtcg';
import { fluent2Adapter } from './fluent2';
import { identityAdapter } from './identity';
import { material3Adapter } from './material3';

export type Adapter = (source: DtcgTree) => CanonicalTokenMap;

/**
 * External theme → adapter → canonical. Each theme directory holds
 * `base.tokens.json` (mode-independent) plus `light.tokens.json` / `dark.tokens.json`;
 * the build merges base + mode and runs the adapter once per mode.
 * Add Carbon, Primer… here (see ROADMAP.md).
 */
export const themeSources: { id: string; dir: string; adapter: Adapter }[] = [
  { id: 'default', dir: 'sources/default', adapter: identityAdapter },
  { id: 'material3', dir: 'sources/material3', adapter: material3Adapter },
  { id: 'fluent2', dir: 'sources/fluent2', adapter: fluent2Adapter },
];

/** Each tenant directory holds partial canonical overrides per mode: `light.tokens.json`, `dark.tokens.json`. */
export const tenantSources: { id: string; dir: string }[] = [
  { id: 'platform', dir: 'tenants/platform' },
  { id: 'acme', dir: 'tenants/acme' },
  { id: 'globex', dir: 'tenants/globex' },
];

export { fluent2Adapter, identityAdapter, material3Adapter };
export * from './dtcg';
