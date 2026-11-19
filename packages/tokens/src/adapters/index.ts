import type { CanonicalTokenMap } from '../canonical';
import type { DtcgTree } from './dtcg';
import { fluent2Adapter } from './fluent2';
import { identityAdapter } from './identity';
import { material3Adapter } from './material3';

export type Adapter = (source: DtcgTree) => CanonicalTokenMap;

/** External theme → adapter → canonical. Add Carbon, Primer… here (see ROADMAP.md). */
export const themeSources: { id: string; source: string; adapter: Adapter }[] = [
  { id: 'default', source: 'sources/default.tokens.json', adapter: identityAdapter },
  { id: 'material3', source: 'sources/material3.tokens.json', adapter: material3Adapter },
  { id: 'fluent2', source: 'sources/fluent2.tokens.json', adapter: fluent2Adapter },
];

export const tenantSources: { id: string; source: string }[] = [
  { id: 'platform', source: 'tenants/platform.tokens.json' },
  { id: 'acme', source: 'tenants/acme.tokens.json' },
  { id: 'globex', source: 'tenants/globex.tokens.json' },
];

export { fluent2Adapter, identityAdapter, material3Adapter };
export * from './dtcg';
