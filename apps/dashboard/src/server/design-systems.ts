import 'server-only';
import { FsDesignSystemStore } from '@ds/tokens/store';
import { DEFAULT_TENANT } from '../tenants';
import { createPublishedResolver } from './published';

/**
 * The design-system store this app serves as its local CDN (`/ds/...`).
 * `DS_STORE_ROOT` overrides the location at runtime; the default is the
 * built-in systems compiled by `@ds/tokens` (resolved in next.config.ts).
 */
const root = process.env.DS_STORE_ROOT ?? process.env.DS_BUILTIN_STORE_ROOT;
if (!root) throw new Error('No design-system store: set DS_STORE_ROOT');

export const store = new FsDesignSystemStore(root, '/ds');

/** Same TTL as the CDN's `current.json` (proposal 001 §2.3): a rollback is live within a minute. */
export const CURRENT_TTL_SECONDS = 60;

/** The version to render for a design system, falling back rather than failing the page. */
export const resolvePublished = createPublishedResolver(store, {
  fallbackId: DEFAULT_TENANT.systemId,
  ttlMs: CURRENT_TTL_SECONDS * 1000,
  missTtlMs: 5_000,
});
