/**
 * The embed tenant registry, backed by the Studio's data: tenants from the tenant
 * registry (seed plus records), and each tenant's embed settings (allowed origins,
 * key hashes) from the Studio repository. Both are revalidated by file stamp on
 * every lookup, so a change made by any worker or process applies at once.
 *
 * Embedding needs a design system that belongs to one tenant: the panel only knows
 * the `system` in its URL. A tenant embeds its own system id after its first
 * publish; before that it renders a built-in system, which it may share with other
 * tenants (new tenants all render `default`). A shared system belongs to no tenant,
 * so such a tenant can neither mint tokens nor open a panel until it publishes.
 */
import { isAllowedOriginFormat, type EmbedTenant, type EmbedTenantRegistry } from '@ds/embed-auth';
import type { Tenant, TenantRegistry } from '../../tenants';
import type { EmbedSettings, StudioRepository } from '../studio/repository';

/** The tenant that owns `systemId` for embedding: its only tenant, or the tenant whose own id it is. */
export function embedOwner(tenants: readonly Tenant[], systemId: string): Tenant | undefined {
  const matches = tenants.filter((t) => t.systemId === systemId);
  return matches.length === 1 ? matches[0] : matches.find((t) => t.id === systemId);
}

export interface StudioEmbedRegistryOptions {
  tenants: Pick<TenantRegistry, 'all'>;
  repository: Pick<StudioRepository, 'getEmbedSettings' | 'embedSettingsStamp'>;
  allowLocalhost: boolean;
}

export function createStudioEmbedRegistry({ tenants, repository, allowLocalhost }: StudioEmbedRegistryOptions): EmbedTenantRegistry {
  const cache = new Map<string, { stamp: string | undefined; settings: EmbedSettings }>();

  async function settings(tenantId: string): Promise<EmbedSettings> {
    const stamp = await repository.embedSettingsStamp(tenantId);
    const hit = cache.get(tenantId);
    if (hit && hit.stamp === stamp) return hit.settings;
    const loaded = await repository.getEmbedSettings(tenantId);
    cache.set(tenantId, { stamp, settings: loaded });
    return loaded;
  }

  async function toEmbed(tenant: Tenant): Promise<EmbedTenant> {
    const { allowedOrigins, keys } = await settings(tenant.id);
    return {
      tenantId: tenant.id,
      systemId: tenant.systemId,
      // Re-checked under the server's policy: a stored localhost origin never applies in production.
      allowedOrigins: allowedOrigins.filter((origin) => isAllowedOriginFormat(origin, { allowLocalhost })),
      keys: keys.map(({ id, sha256 }) => ({ id, sha256 })),
    };
  }

  return {
    async byId(tenantId) {
      const all = await tenants.all();
      const tenant = all.find((t) => t.id === tenantId);
      return tenant && embedOwner(all, tenant.systemId)?.id === tenant.id ? toEmbed(tenant) : undefined;
    },
    async bySystem(systemId) {
      const owner = embedOwner(await tenants.all(), systemId);
      return owner && toEmbed(owner);
    },
  };
}
