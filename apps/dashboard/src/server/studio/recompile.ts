/**
 * Recompile on a canonical minor (proposal 001 §2.1, §2.3): every Studio-managed
 * tenant's current version is compiled again from its recorded input and pins
 * against the current canonical contract, published as the next patch version,
 * and made current. Versions already compiled against this canonical version are
 * left alone, so running it twice publishes nothing new. Each tenant is handled
 * under its Studio lock, so a publish or rollback cannot interleave.
 */
import { canonicalVersion, parseArtifacts, type DesignSystem, type DesignSystemStore } from '@ds/tokens';
import { publish, PublishBlockedError } from '@ds/token-compiler';
import type { Tenant, TenantRegistry } from '../../tenants';
import { compileInputFor } from './inputs';
import type { StudioRepository } from './repository';
import { nextPatch } from './versions';

export type RecompileOutcome =
  | { tenantId: string; status: 'published'; from: string; to: string }
  | { tenantId: string; status: 'up-to-date'; version: string }
  | { tenantId: string; status: 'failed'; from?: string; reason: string };

export interface RecompileDeps {
  store: DesignSystemStore;
  repository: StudioRepository;
  presets: readonly DesignSystem[];
  tenants: Pick<TenantRegistry, 'all'>;
  onCurrentChanged?: (systemId: string) => void;
  now?: () => Date;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function recompileTenant(deps: RecompileDeps, tenant: Tenant): Promise<RecompileOutcome | undefined> {
  const { store, repository, presets, onCurrentChanged, now = () => new Date() } = deps;
  const current = await store.getCurrent(tenant.id);
  if (!current) return undefined;
  const artifacts = await store.getVersion(tenant.id, current);
  if (artifacts && parseArtifacts(artifacts).manifest.canonicalVersion === canonicalVersion) {
    return { tenantId: tenant.id, status: 'up-to-date', version: current };
  }
  const record = await repository.getVersion(tenant.id, current);
  if (!record) return { tenantId: tenant.id, status: 'failed', from: current, reason: 'no recorded input for the current version' };
  const version = nextPatch(current, await store.listVersions(tenant.id));
  try {
    // Same order as a Studio publish: the version, then its record, then the pointer.
    await publish(store, compileInputFor(tenant, version, record.input), {
      presets,
      beforeCurrent: () =>
        repository.saveVersion(tenant.id, { version, publishedAt: now().toISOString(), canonicalVersion, reason: 'recompile', input: record.input }),
    });
    onCurrentChanged?.(tenant.id);
    return { tenantId: tenant.id, status: 'published', from: current, to: version };
  } catch (err) {
    return { tenantId: tenant.id, status: 'failed', from: current, reason: err instanceof PublishBlockedError ? err.message : `recompile failed: ${message(err)}` };
  }
}

export async function recompileAll(deps: RecompileDeps): Promise<RecompileOutcome[]> {
  const outcomes: RecompileOutcome[] = [];
  // Studio-managed tenants render the design system the Studio publishes under their own id.
  for (const tenant of (await deps.tenants.all()).filter((t) => t.systemId === t.id)) {
    try {
      const outcome = await deps.repository.withLock(tenant.id, () => recompileTenant(deps, tenant));
      if (outcome) outcomes.push(outcome);
    } catch (err) {
      outcomes.push({ tenantId: tenant.id, status: 'failed', reason: `recompile failed: ${message(err)}` });
    }
  }
  return outcomes;
}
