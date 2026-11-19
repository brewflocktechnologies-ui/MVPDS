import 'server-only';
import { presetList } from '@ds/tokens';
import { builtInSystems } from '@ds/tokens/catalog';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { createTenantRegistry, DEFAULT_TENANT, seedTenants } from '../tenants';
import { storageConfig, studioEnabled } from './config';
import { createPublishedResolver } from './published';
import { FsFontStore } from './studio/fonts';
import { FsStudioRepository } from './studio/fs-repository';
import { createStudio } from './studio/studio';

/**
 * The app's storage, wired once per server process (see config.ts for the environment):
 * the design-system store this app serves as its local CDN (`/ds/...`), the font
 * store (`/fonts/...`), the Studio repository and the tenant registry.
 */
if (studioEnabled() && !process.env.DS_STORE_ROOT) {
  // The built-in store is build output (`pnpm tokens` wipes it): never write tenant data there.
  throw new Error('STUDIO_ENABLED=1 needs a writable design-system store: set DS_STORE_ROOT');
}
const config = storageConfig(process.env, process.env.DS_BUILTIN_STORE_ROOT);

export const store = new FsDesignSystemStore(config.storeRoot, '/ds');
export const fonts = new FsFontStore(config.fontsRoot);
export const repository = new FsStudioRepository(config.studioRoot);

/** Same TTL as the CDN's `current.json` (proposal 001 §2.3): a rollback is live within a minute. */
export const CURRENT_TTL_SECONDS = 60;

/** The version to render for a design system, falling back rather than failing the page. */
export const resolvePublished = createPublishedResolver(store, {
  fallbackId: DEFAULT_TENANT.systemId,
  ttlMs: CURRENT_TTL_SECONDS * 1000,
  missTtlMs: 5_000,
});

/** Seed tenants plus the Studio's tenant records. */
export const tenantRegistry = createTenantRegistry({
  seed: seedTenants,
  load: () => repository.listTenants(),
  ttlMs: CURRENT_TTL_SECONDS * 1000,
});

export const presets = builtInSystems.filter((s) => presetList.some((p) => p.id === s.manifest.id));

export const studio = createStudio({
  store,
  repository,
  fonts,
  presets,
  tenants: tenantRegistry,
  // This process renders the new version on its next request; other instances within the TTL.
  onCurrentChanged: (systemId) => resolvePublished.invalidate(systemId),
});
