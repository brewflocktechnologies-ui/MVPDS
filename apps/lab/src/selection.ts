import { useDesignSystem } from '@ds/engine/react';
import { fixtureSystemId, parseFixtureSystemId, presetList, tenantList } from '@ds/tokens';
import type { PlatformSystem } from '@ds/platform-client';
import { usePlatformCatalog } from './platform';

/** A published tenant's name in the Tenant picker. A tenant with a fixture tenant's id (Acme after its first publish) says so, to tell the two apart. */
export function publishedTenantName(t: PlatformSystem, fixtureTenantIds: ReadonlySet<string>): string {
  const name = t.tenant?.name ?? t.label;
  return fixtureTenantIds.has(t.id) ? `${name} (published)` : name;
}

/**
 * The lab's selection over the engine's single design-system id. Two kinds of system can be selected:
 *   - fixture systems, a preset × tenant pair compiled as `<tenant>--<preset>` (platform = the preset);
 *   - platform tenants, published in the Studio and loaded from the platform: one system whose id is
 *     the tenant's id (never a fixture id, so it must not be parsed as one).
 * `preset` and `tenant` describe the fixture selection and are undefined while a platform tenant is selected.
 */
export function useLabSelection() {
  const { system, setSystem } = useDesignSystem();
  const { systems: platformTenants } = usePlatformCatalog();
  const isPlatformTenant = (id: string) => platformTenants.some((t) => t.id === id);

  const platformTenant = platformTenants.find((t) => t.id === system.manifest.id);
  const fixture = platformTenant ? undefined : parseFixtureSystemId(system.manifest.id);
  const presetMeta = presetList.find((p) => p.id === fixture?.preset);
  const tenantMeta = tenantList.find((t) => t.id === fixture?.tenant);
  return {
    preset: fixture?.preset,
    tenant: fixture?.tenant,
    presetMeta,
    tenantMeta,
    tenantName: platformTenant ? (platformTenant.tenant?.name ?? platformTenant.label) : (tenantMeta?.name ?? fixture!.tenant),
    presets: presetList,
    tenants: tenantList,
    /** Tenants published on the platform (empty when the catalogue is off or unreachable). */
    platformTenants,
    platformTenant,
    // Updaters, not render-time values: two picks in one tick (theme then tenant) compose.
    // From a platform tenant, picking a preset or a fixture tenant starts from the platform tenant / Default preset.
    setPreset: (id: string) => setSystem((current) => fixtureSystemId(isPlatformTenant(current) ? 'platform' : parseFixtureSystemId(current).tenant, id)),
    setTenant: (id: string) => setSystem((current) => fixtureSystemId(id, isPlatformTenant(current) ? 'default' : parseFixtureSystemId(current).preset)),
    setPlatformTenant: (id: string) => setSystem(id),
  };
}
