/** Identity adapter: for themes authored directly in canonical DTCG (the Default theme). */
import type { CanonicalTokenMap } from '../canonical';
import { assertCompleteCanonical, flattenDtcg, type DtcgTree } from './dtcg';

export function identityAdapter(source: DtcgTree): CanonicalTokenMap {
  const flat = Object.fromEntries(Object.entries(flattenDtcg(source)).map(([k, v]) => [k, String(v)]));
  assertCompleteCanonical(flat, 'identity');
  return flat;
}
