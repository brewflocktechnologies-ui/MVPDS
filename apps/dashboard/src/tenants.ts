/**
 * Tenant registry: which design system a request host renders.
 *
 * The registry is data. The tenants below are the seed; tenants the Studio
 * creates (and seed tenants whose design system the Studio has published) are
 * records in the Studio repository, which override the seed by id. Code owns
 * only what ships with the platform, so onboarding a tenant needs no deploy.
 *
 * The host is the only input. Deployments must make `Host` trustworthy: behind
 * a reverse proxy or CDN, forward only allow-listed host names (and never
 * derive the tenant from a client-suppliable header such as `X-Forwarded-Host`
 * unless the proxy overwrites it). An unknown host falls back to the default
 * tenant, never to another tenant.
 */
import { assertValidSystemId, presetList } from '@ds/tokens';

export interface Tenant {
  /** Stable id; also the id of the design system the Studio publishes for this tenant. */
  id: string;
  /** Host name without port, lowercase. */
  host: string;
  /** Published design-system id served under /ds/<id>/. */
  systemId: string;
  /** Display name. */
  name: string;
}

export const DEFAULT_TENANT: Tenant = { id: 'platform', host: 'localhost', systemId: 'default', name: 'Platform' };

/** The tenants that ship with the platform (the registry's seed). */
export const seedTenants: readonly Tenant[] = [
  DEFAULT_TENANT,
  { id: 'acme', host: 'acme.localhost', systemId: 'acme--fluent2', name: 'Acme Corp' },
  { id: 'globex', host: 'globex.localhost', systemId: 'globex--material3', name: 'Globex' },
];

/** Host name without port, lowercase (`Acme.LocalHost:3000` → `acme.localhost`). */
export function normalizeHost(host: string | null | undefined): string {
  return (host ?? '').trim().toLowerCase().replace(/:\d+$/, '');
}

const HOST_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HOST_PATTERN = new RegExp(`^${HOST_LABEL}(?:\\.${HOST_LABEL})*$`);
const MAX_NAME = 80;
/** Path segments under the store root that are not design systems. */
const RESERVED_TENANT_IDS = new Set(['fonts']);

/** Why `tenant` is not a valid record (the first problem per field), or an empty object. */
export function tenantProblems(tenant: Tenant): Partial<Record<keyof Tenant, string>> {
  const problems: Partial<Record<keyof Tenant, string>> = {};
  try {
    assertValidSystemId(tenant.id);
    if (tenant.id.includes('--') || presetList.some((p) => p.id === tenant.id) || RESERVED_TENANT_IDS.has(tenant.id)) {
      problems.id = `"${tenant.id}" is reserved`;
    }
  } catch {
    problems.id = 'Use lowercase letters, digits and single dashes (max 64).';
  }
  if (tenant.host.length > 253 || !HOST_PATTERN.test(tenant.host)) problems.host = 'Use a lowercase host name such as initech.localhost.';
  try {
    assertValidSystemId(tenant.systemId);
  } catch {
    problems.systemId = 'Not a valid design-system id.';
  }
  if (tenant.name.trim().length === 0 || tenant.name.length > MAX_NAME || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(tenant.name)) {
    problems.name = `Use 1–${MAX_NAME} characters without control characters.`;
  }
  return problems;
}

/** Seed tenants overridden by stored records (by id), then the stored-only tenants. */
export function mergeTenants(seed: readonly Tenant[], stored: readonly Tenant[]): Tenant[] {
  const byId = new Map(stored.map((t) => [t.id, t]));
  return [...seed.map((t) => byId.get(t.id) ?? t), ...stored.filter((t) => !seed.some((s) => s.id === t.id))];
}

/** Tenant for a `Host` header value (`acme.localhost:3000`); unknown hosts get the default tenant. */
export function tenantForHost(tenants: readonly Tenant[], host: string | null | undefined): Tenant {
  const name = normalizeHost(host);
  return tenants.find((t) => t.host === name) ?? tenants.find((t) => t.id === DEFAULT_TENANT.id) ?? DEFAULT_TENANT;
}

export interface TenantRegistry {
  /** Every tenant: the seed, overridden and extended by stored records. */
  all(): Promise<Tenant[]>;
  forHost(host: string | null | undefined): Promise<Tenant>;
  /** Forget the cached list (after this process changed a record). */
  invalidate(): void;
}

export interface TenantRegistryOptions {
  seed: readonly Tenant[];
  /** Stored tenant records. */
  load: () => Promise<Tenant[]>;
  /** How long a loaded list is trusted (other processes may change records). */
  ttlMs: number;
  now?: () => number;
  log?: (message: string, error?: unknown) => void;
}

/**
 * The registry with a short-lived cache. A failed load is logged and the last
 * good list (or the seed alone) is served, so a corrupt record file never takes
 * every tenant down.
 */
export function createTenantRegistry({ seed, load, ttlMs, now = Date.now, log = console.error }: TenantRegistryOptions): TenantRegistry {
  let cached: { tenants: Tenant[]; expires: number } | undefined;
  let lastGood: Tenant[] = [...seed];
  let generation = 0;

  async function all(): Promise<Tenant[]> {
    if (cached && cached.expires > now()) return cached.tenants;
    const started = generation;
    let tenants: Tenant[];
    try {
      tenants = mergeTenants(seed, await load());
      lastGood = tenants;
    } catch (error) {
      log('[studio] cannot read tenant records; serving the last good registry', error);
      tenants = lastGood;
    }
    // A write that invalidated the cache while this load ran wins: don't cache a stale list.
    if (started === generation) cached = { tenants, expires: now() + ttlMs };
    return tenants;
  }

  return {
    all,
    forHost: async (host) => tenantForHost(await all(), host),
    invalidate: () => {
      cached = undefined;
      generation++;
    },
  };
}
