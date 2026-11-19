/**
 * Recompile on a canonical minor (proposal 001 §2.1, §2.3): every Studio-managed
 * tenant's current version is compiled again from its recorded input and pins
 * against the current canonical contract, published as the next patch version,
 * and made current. Versions already compiled against this canonical version are
 * left alone, so running it twice publishes nothing new.
 */
import { canonicalVersion, parseArtifacts, type DesignSystem, type DesignSystemStore } from '@ds/tokens';
import { publish, PublishBlockedError } from '@ds/token-compiler';
import type { TenantRegistry } from '../../tenants';
import { compileInputFor } from './inputs';
import type { StudioRepository } from './repository';
import { nextPatch } from './versions';

export type RecompileOutcome =
  | { tenantId: string; status: 'published'; from: string; to: string }
  | { tenantId: string; status: 'up-to-date'; version: string }
  | { tenantId: string; status: 'failed'; from: string; reason: string };

export interface RecompileDeps {
  store: DesignSystemStore;
  repository: StudioRepository;
  presets: readonly DesignSystem[];
  tenants: Pick<TenantRegistry, 'all'>;
  onCurrentChanged?: (systemId: string) => void;
  now?: () => Date;
}

export async function recompileAll({ store, repository, presets, tenants, onCurrentChanged, now = () => new Date() }: RecompileDeps): Promise<RecompileOutcome[]> {
  const outcomes: RecompileOutcome[] = [];
  // Studio-managed tenants render the design system the Studio publishes under their own id.
  for (const tenant of (await tenants.all()).filter((t) => t.systemId === t.id)) {
    const current = await store.getCurrent(tenant.id);
    if (!current) continue;
    const artifacts = await store.getVersion(tenant.id, current);
    if (artifacts && parseArtifacts(artifacts).manifest.canonicalVersion === canonicalVersion) {
      outcomes.push({ tenantId: tenant.id, status: 'up-to-date', version: current });
      continue;
    }
    const record = await repository.getVersion(tenant.id, current);
    if (!record) {
      outcomes.push({ tenantId: tenant.id, status: 'failed', from: current, reason: 'no recorded input for the current version' });
      continue;
    }
    const version = nextPatch(current, await store.listVersions(tenant.id));
    try {
      await publish(store, compileInputFor(tenant, version, record.input), { presets });
      await repository.saveVersion(tenant.id, { version, publishedAt: now().toISOString(), canonicalVersion, reason: 'recompile', input: record.input });
      onCurrentChanged?.(tenant.id);
      outcomes.push({ tenantId: tenant.id, status: 'published', from: current, to: version });
    } catch (err) {
      const reason = err instanceof PublishBlockedError ? err.message : `recompile failed: ${err instanceof Error ? err.message : String(err)}`;
      outcomes.push({ tenantId: tenant.id, status: 'failed', from: current, reason });
    }
  }
  return outcomes;
}
