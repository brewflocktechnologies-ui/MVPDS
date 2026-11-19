/**
 * Tenant registry: which design system a request host renders.
 *
 * The host is the only input. Deployments must make `Host` trustworthy: behind
 * a reverse proxy or CDN, forward only allow-listed host names (and never
 * derive the tenant from a client-suppliable header such as `X-Forwarded-Host`
 * unless the proxy overwrites it). An unknown host falls back to the default
 * tenant, never to another tenant.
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

const byHost = new Map(tenants.map((t) => [t.host, t]));

/** Tenant for a `Host` header value (`acme.localhost:3000`); unknown hosts get the default tenant. */
export function tenantForHost(host: string | null | undefined): Tenant {
  const name = (host ?? '').trim().toLowerCase().replace(/:\d+$/, '');
  return byHost.get(name) ?? DEFAULT_TENANT;
}
