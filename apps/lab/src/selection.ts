import { useDesignSystem } from '@ds/engine/react';
import { fixtureSystemId, parseFixtureSystemId, presetList, tenantList } from '@ds/tokens';

/**
 * The lab's preset × tenant pickers over the engine's single design-system id.
 * Fixture systems are compiled as `<tenant>--<preset>` (platform = the preset).
 */
export function useLabSelection() {
  const { system, setSystem } = useDesignSystem();
  const { tenant, preset } = parseFixtureSystemId(system.manifest.id);
  const presetMeta = presetList.find((p) => p.id === preset);
  const tenantMeta = tenantList.find((t) => t.id === tenant);
  return {
    preset,
    tenant,
    presetMeta,
    tenantMeta,
    tenantName: tenantMeta?.name ?? tenant,
    presets: presetList,
    tenants: tenantList,
    // Updaters, not render-time values: two picks in one tick (theme then tenant) compose.
    setPreset: (id: string) => setSystem((current) => fixtureSystemId(parseFixtureSystemId(current).tenant, id)),
    setTenant: (id: string) => setSystem((current) => fixtureSystemId(id, parseFixtureSystemId(current).preset)),
  };
}
