/**
 * What the admin themes gallery (`/studio/themes`) shows: every registered tenant with the design system it
 * renders right now, and a few colours of it per mode. Read from the store, never from a request, and never
 * throws for one broken tenant: that tenant's entry says what is wrong and the rest still list.
 */
import { colorModes, parseArtifacts, type ColorMode, type DesignSystemStore } from '@ds/tokens';
import type { Tenant, TenantRegistry } from '../tenants';

export interface ThemeColors {
  brand: string;
  canvas: string;
  text: string;
}

export interface ThemeEntry {
  tenant: Tenant;
  /** The design system this tenant renders: its own once published, until then a built-in (Default or a fixture). */
  systemId: string;
  /** The current published version, or undefined when it cannot be read (see `problem`). */
  version?: string;
  /** True once the tenant has published its own system (`systemId` is the tenant's id). */
  own: boolean;
  colors?: Record<ColorMode, ThemeColors>;
  /** Why this tenant's system cannot be shown. */
  problem?: string;
}

export interface ListThemesOptions {
  tenants: Pick<TenantRegistry, 'all'>;
  store: Pick<DesignSystemStore, 'getCurrent' | 'getVersion'>;
  log?: (message: string, error?: unknown) => void;
}

async function entryFor(tenant: Tenant, store: ListThemesOptions['store']): Promise<ThemeEntry> {
  const base = { tenant, systemId: tenant.systemId, own: tenant.systemId === tenant.id };
  const version = await store.getCurrent(tenant.systemId);
  if (!version) return { ...base, problem: `${tenant.systemId} has no published version` };
  const artifacts = await store.getVersion(tenant.systemId, version);
  if (!artifacts) return { ...base, problem: `${tenant.systemId}@${version} is missing from the store` };
  const { tokens } = parseArtifacts(artifacts);
  const colors = Object.fromEntries(
    colorModes.map((mode) => [mode, { brand: tokens[mode]['color.brand.background'], canvas: tokens[mode]['color.surface.canvas'], text: tokens[mode]['color.foreground.1'] }]),
  ) as Record<ColorMode, ThemeColors>;
  return { ...base, version, colors };
}

/** Every registered tenant, in registry order (the seed tenants first). */
export async function listThemes({ tenants, store, log = console.error }: ListThemesOptions): Promise<ThemeEntry[]> {
  return Promise.all(
    (await tenants.all()).map((tenant) =>
      entryFor(tenant, store).catch((error: unknown) => {
        log(`[themes] cannot read the design system of "${tenant.id}"`, error);
        return { tenant, systemId: tenant.systemId, own: tenant.systemId === tenant.id, problem: `${tenant.systemId} could not be read` } satisfies ThemeEntry;
      }),
    ),
  );
}
