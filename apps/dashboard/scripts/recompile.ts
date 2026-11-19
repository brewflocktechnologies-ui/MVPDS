/**
 * `pnpm --filter dashboard recompile` (root: `pnpm studio:recompile`): after a
 * canonical minor, recompiles every Studio-managed tenant's current version from
 * its recorded input and pins, publishes it as the next patch and moves the
 * pointer. Reads the same environment as the app (DS_STORE_ROOT, STUDIO_DATA_ROOT;
 * `.env.development` when present). Exits 1 if any tenant failed.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { presetList } from '@ds/tokens';
import { builtInSystems } from '@ds/tokens/catalog';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { storageConfig } from '../src/server/config';
import { FsStudioRepository } from '../src/server/studio/fs-repository';
import { recompileAll } from '../src/server/studio/recompile';
import { createTenantRegistry, seedTenants } from '../src/tenants';

const builtInRoot = join(dirname(createRequire(import.meta.url).resolve('@ds/tokens/systems.json')), 'ds');
const config = storageConfig(process.env, builtInRoot);
const repository = new FsStudioRepository(config.studioRoot);

const outcomes = await recompileAll({
  store: new FsDesignSystemStore(config.storeRoot),
  repository,
  presets: builtInSystems.filter((s) => presetList.some((p) => p.id === s.manifest.id)),
  tenants: createTenantRegistry({ seed: seedTenants, load: () => repository.listTenants(), ttlMs: 0 }),
});

for (const o of outcomes) {
  if (o.status === 'published') console.log(`${o.tenantId}: ${o.from} → ${o.to}`);
  else if (o.status === 'up-to-date') console.log(`${o.tenantId}: ${o.version} is up to date`);
  else console.error(`${o.tenantId}: ${o.from} not recompiled: ${o.reason}`);
}
console.log(`[recompile] ${outcomes.filter((o) => o.status === 'published').length} published, store ${config.storeRoot}`);
if (outcomes.some((o) => o.status === 'failed')) process.exit(1);
