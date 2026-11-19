import 'server-only';
import { FsDesignSystemStore } from '@ds/tokens/store';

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

const currentCache = new Map<string, { version: string; expires: number }>();

/** The published version `current.json` points at, cached in memory for `CURRENT_TTL_SECONDS`. */
export async function currentVersion(systemId: string): Promise<string> {
  const cached = currentCache.get(systemId);
  if (cached && cached.expires > Date.now()) return cached.version;
  const version = await store.getCurrent(systemId);
  if (!version) throw new Error(`Design system "${systemId}" has no published version`);
  currentCache.set(systemId, { version, expires: Date.now() + CURRENT_TTL_SECONDS * 1000 });
  return version;
}
