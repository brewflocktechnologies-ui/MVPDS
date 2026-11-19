/**
 * Tenant registry: which design system a request host renders. Shared by
 * `proxy.ts` (resolves it) and the root layout (reads what the proxy resolved).
 */

export interface Tenant {
  /** Host name without port, lowercase. */
  host: string;
  /** Published design-system id served under /ds/<id>/. */
  systemId: string;
  /** Display name. */
  name: string;
}

export const DEFAULT_TENANT: Tenant = { host: 'localhost', systemId: 'default', name: 'Platform' };

export const tenants: readonly Tenant[] = [
  DEFAULT_TENANT,
  { host: 'acme.localhost', systemId: 'acme--fluent2', name: 'Acme Corp' },
  { host: 'globex.localhost', systemId: 'globex--material3', name: 'Globex' },
];

/** Request header carrying the resolved design-system id from the proxy to the app. */
export const SYSTEM_HEADER = 'x-ds-system';

const byHost = new Map(tenants.map((t) => [t.host, t]));
const bySystem = new Map(tenants.map((t) => [t.systemId, t]));

/** Tenant for a `Host` header value (`acme.localhost:3000`); unknown hosts get the default tenant. */
export function tenantForHost(host: string | null | undefined): Tenant {
  const name = (host ?? '').trim().toLowerCase().replace(/:\d+$/, '');
  return byHost.get(name) ?? DEFAULT_TENANT;
}

/** Tenant for a design-system id resolved by the proxy; anything unregistered gets the default tenant. */
export function tenantForSystem(systemId: string | null | undefined): Tenant {
  return (systemId && bySystem.get(systemId)) || DEFAULT_TENANT;
}
