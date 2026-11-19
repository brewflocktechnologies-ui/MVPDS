import 'server-only';
import { DEFAULT_TENANT } from '../tenants';
import { presets } from './catalog';
import { createPublishedResolver } from './published';
import { CURRENT_TTL_SECONDS, fonts, pointerStamp, repository, store, tenantRegistry } from './storage';
import { createStudio } from './studio/studio';

export { CURRENT_TTL_SECONDS, fonts, repository, store, tenantRegistry };

/** The version to render for a design system, falling back rather than failing the page. */
export const resolvePublished = createPublishedResolver(store, {
  fallbackId: DEFAULT_TENANT.systemId,
  ttlMs: CURRENT_TTL_SECONDS * 1000,
  missTtlMs: 5_000,
  stamp: pointerStamp,
});

export const studio = createStudio({
  store,
  repository,
  fonts,
  presets,
  tenants: tenantRegistry,
  // This worker renders the new version on its next request; others see the pointer's new stamp.
  onCurrentChanged: (systemId) => resolvePublished.invalidate(systemId),
});
