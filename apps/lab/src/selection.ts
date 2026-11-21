import { useDesignSystem } from '@ds/engine/react';
import { catalogTenants, PLATFORM_TENANT, tenantOfCatalogSystem, tenantSystems, variantLabel, type TenantEntry } from '@ds/platform-client/browser';
import { isTenantScoped, usePlatformCatalog } from './platform';

export interface LabTheme {
  /** The system id. */
  id: string;
  /** The system's label without the "<Tenant> - " prefix, or `Default` for the tenant's default system. */
  label: string;
}

export interface LabTenant extends TenantEntry {
  /** One line for the picker's title and the Settings list. */
  description: string;
}

/**
 * The lab's selection over the engine's single design-system id. The Tenant picker lists `Platform` (the built-in
 * Default system) and the tenants published on the platform catalogue; picking one selects the tenant's default
 * system. The tenant of the current system is derived from the catalogue (a system's `tenant.id`, or Platform for
 * the built-in `default`), so the id is the only state, and a tenant's other systems are selectable through
 * `setSystem` (updater form: two changes in one tick compose from the latest id).
 * The Theme selector lists the selected tenant's systems and exists only when it has more than one.
 * In a tenant-scoped run (DS_SCOPE=tenant) only that tenant is offered.
 */
export function useLabSelection() {
  const { system, setSystem } = useDesignSystem();
  const catalog = usePlatformCatalog();
  const scoped = isTenantScoped(catalog);

  const published: LabTenant[] = catalogTenants(catalog).map((t) => {
    const s = catalog.systems.find((x) => x.id === t.system);
    return { ...t, description: `${s?.tenant?.host ?? t.id}, version ${s?.version ?? ''}, published on the platform` };
  });
  const tenants: LabTenant[] = scoped ? published : [{ ...PLATFORM_TENANT, description: 'The built-in default design system' }, ...published];

  const current = tenantOfCatalogSystem(catalog, system.manifest.id);
  const own = tenantSystems(catalog, current.id);
  /** The selected tenant's systems for the Theme selector (empty unless the tenant has more than one). */
  const themes: LabTheme[] = own.length > 1 ? own.map((s) => ({ id: s.id, label: variantLabel(s, s.id === current.system) })) : [];
  return {
    themes,
    system,
    /** The tenant the selected system belongs to. */
    tenant: current,
    tenantName: current.name,
    /** Platform (unless scoped), then the published tenants. */
    tenants,
    /** True when the selected system is a published tenant's (not the Platform default). */
    isPublished: current.id !== PLATFORM_TENANT.id,
    /** Selects a tenant's default system. */
    selectTenant: (id: string) => {
      const target = tenants.find((t) => t.id === id);
      if (target) setSystem(() => target.system);
    },
    /** Selects any system id (updater form: `setSystem((current) => next)`). */
    setSystem,
  };
}
