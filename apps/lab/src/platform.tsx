/**
 * The platform's tenant design systems, as loaded by the dev server (`virtual:ds-platform-catalog`, see
 * vite.config.ts and docs/integration/platform-catalog.md). Components read them through this context, so
 * tests can supply a catalogue without a platform, and the default (no provider) is "no platform tenants".
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { PlatformCatalog } from '@ds/platform-client';

const NO_CATALOG: PlatformCatalog = { status: 'disabled', warnings: [], platformUrl: '', scope: 'all', systems: [], css: '', fetchedAt: '' };

const PlatformCatalogContext = createContext<PlatformCatalog>(NO_CATALOG);

export function PlatformCatalogProvider({ catalog, children }: Readonly<{ catalog: PlatformCatalog; children: ReactNode }>) {
  return <PlatformCatalogContext.Provider value={catalog}>{children}</PlatformCatalogContext.Provider>;
}

export const usePlatformCatalog = () => useContext(PlatformCatalogContext);

/**
 * A tenant-scoped run (DS_SCOPE=tenant) that found its tenant: only that tenant is offered. A scoped run that found
 * nothing (platform down) is not scoped, so the fixed pickers stay usable.
 */
export const isTenantScoped = (catalog: PlatformCatalog) => catalog.scope === 'tenant' && catalog.systems.length > 0;

/**
 * In a tenant-scoped run only that tenant is selectable, so a stored selection of anything else (from an
 * earlier unscoped run) is replaced by it before the provider reads storage.
 */
export function ensureTenantSelection(storageKey: string, allowed: readonly string[], fallback: string | undefined): void {
  if (!fallback) return;
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}') as { system?: unknown; mode?: unknown };
    if (typeof stored.system === 'string' && allowed.includes(stored.system)) return;
    window.localStorage.setItem(storageKey, JSON.stringify({ ...stored, system: fallback }));
  } catch {
    // Storage unavailable: the provider starts from its defaults, and the first system in the list is used.
  }
}
