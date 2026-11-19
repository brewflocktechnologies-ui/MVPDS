import { assertValidVersion, type DesignSystemStore } from '@ds/tokens';

export interface PublishedSystem {
  /** The design system to render: the requested one, or the fallback when it has no usable version. */
  systemId: string;
  version: string;
}

export interface PublishedResolverOptions {
  /** Rendered when a system has no usable version and never had one (e.g. `default`). */
  fallbackId: string;
  /** How long a resolved pointer is trusted (the CDN's `current.json` TTL). */
  ttlMs: number;
  /** How long a failed lookup is remembered before the store is asked again. */
  missTtlMs: number;
  now?: () => number;
  log?: (message: string, error?: unknown) => void;
}

/**
 * Resolves which version of a design system to render, from the store's
 * `current.json` pointer, without ever taking the page down:
 *  - pointers are cached for `ttlMs`, and concurrent lookups share one request;
 *  - a missing or corrupt pointer is logged and remembered for `missTtlMs`; the
 *    system's last-known-good version is served meanwhile;
 *  - with no last-known-good version, the `fallbackId` system is served instead.
 * Throws only when the fallback itself is unavailable.
 */
export function createPublishedResolver(
  store: Pick<DesignSystemStore, 'getCurrent'>,
  { fallbackId, ttlMs, missTtlMs, now = Date.now, log = console.error }: PublishedResolverOptions,
): (systemId: string) => Promise<PublishedSystem> {
  const fresh = new Map<string, { version: string; expires: number }>();
  const lastGood = new Map<string, string>();
  const missUntil = new Map<string, number>();
  const inFlight = new Map<string, Promise<string | undefined>>();

  async function load(id: string): Promise<string | undefined> {
    try {
      const version = await store.getCurrent(id);
      if (!version) throw new Error('current.json is missing');
      assertValidVersion(version);
      fresh.set(id, { version, expires: now() + ttlMs });
      lastGood.set(id, version);
      missUntil.delete(id);
      return version;
    } catch (error) {
      missUntil.set(id, now() + missTtlMs);
      const good = lastGood.get(id);
      log(`[ds] cannot read the current version of "${id}"; ${good ? `serving last-known-good ${good}` : 'no last-known-good version'}`, error);
      return good;
    }
  }

  function version(id: string): Promise<string | undefined> {
    const hit = fresh.get(id);
    if (hit && hit.expires > now()) return Promise.resolve(hit.version);
    if ((missUntil.get(id) ?? 0) > now()) return Promise.resolve(lastGood.get(id));
    let pending = inFlight.get(id);
    if (!pending) {
      pending = load(id).finally(() => inFlight.delete(id));
      inFlight.set(id, pending);
    }
    return pending;
  }

  return async (systemId) => {
    const own = await version(systemId);
    if (own) return { systemId, version: own };
    if (systemId !== fallbackId) {
      const fallback = await version(fallbackId);
      if (fallback) {
        log(`[ds] rendering "${fallbackId}" instead of "${systemId}"`);
        return { systemId: fallbackId, version: fallback };
      }
    }
    throw new Error(`No published version of "${systemId}" or the fallback "${fallbackId}"`);
  };
}
