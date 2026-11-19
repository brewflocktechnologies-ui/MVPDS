/**
 * Fluent 2 → Canonical adapter.
 *
 * The canonical vocabulary is seeded from Fluent 2, so most tokens map 1:1 via
 * their `seed`. Only semantic roles Fluent expresses differently are overridden.
 */
import { canonicalTokens, type CanonicalTokenMap } from '../canonical';
import { deriveRules } from '../derive';
import { completeCanonical, flattenDtcg, type DtcgTree } from './dtcg';

/** Canonical names whose Fluent source differs from the schema seed. */
const overrides: Record<string, string> = {
  // Fluent v9 Card uses borderRadiusMedium; inputs and buttons too.
  'radius.surface': 'borderRadiusMedium',
};

/** Fluent 2 source → canonical values it can express (derivable tokens may be omitted). */
export function fluent2Map(source: DtcgTree): Record<string, string> {
  // Fluent groups are presentational only; tokens are addressed by their unique leaf name.
  const byLeaf = new Map<string, string>();
  for (const [path, value] of Object.entries(flattenDtcg(source))) {
    const leaf = path.split('.').pop()!;
    if (byLeaf.has(leaf)) throw new Error(`[fluent2 adapter] duplicate Fluent token "${leaf}"`);
    byLeaf.set(leaf, String(value));
  }

  const map: Record<string, string> = {};
  for (const def of canonicalTokens) {
    const fluentName = overrides[def.name] ?? def.seed;
    const value = byLeaf.get(fluentName);
    if (value === undefined) {
      // Derivable tokens may be absent from the source; derive rules fill them.
      if (def.name in deriveRules) continue;
      throw new Error(`[fluent2 adapter] missing source token "${fluentName}" for ${def.name}`);
    }
    map[def.name] = value;
  }
  return map;
}

export function fluent2Adapter(source: DtcgTree): CanonicalTokenMap {
  return completeCanonical(fluent2Map(source), 'fluent2');
}
