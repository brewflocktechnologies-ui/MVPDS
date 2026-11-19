/**
 * In-memory token bucket per key (e.g. client address). Single process only:
 * a multi-instance deployment needs a shared store (or the edge's limiter)
 * behind the same `take` interface.
 */
export interface RateLimiter {
  /** Takes one token for `key`; false when the bucket is empty. */
  take(key: string): boolean;
}

export interface TokenBucketOptions {
  /** Burst size. */
  capacity: number;
  refillPerSecond: number;
  /** Milliseconds; tests only. */
  now?: () => number;
  /** Bound on tracked keys; full (idle) buckets are dropped first. */
  maxKeys?: number;
}

interface Bucket {
  tokens: number;
  updated: number;
}

export class TokenBucketLimiter implements RateLimiter {
  readonly #buckets = new Map<string, Bucket>();
  readonly #capacity: number;
  readonly #refillPerMs: number;
  readonly #now: () => number;
  readonly #maxKeys: number;

  constructor({ capacity, refillPerSecond, now = Date.now, maxKeys = 10_000 }: TokenBucketOptions) {
    if (!(capacity >= 1) || !(refillPerSecond > 0)) throw new Error('[embed-auth] the rate limit needs capacity >= 1 and refillPerSecond > 0');
    this.#capacity = capacity;
    this.#refillPerMs = refillPerSecond / 1000;
    this.#now = now;
    this.#maxKeys = maxKeys;
  }

  take(key: string): boolean {
    const now = this.#now();
    const bucket = this.#buckets.get(key) ?? this.#add(key, now);
    bucket.tokens = Math.min(this.#capacity, bucket.tokens + (now - bucket.updated) * this.#refillPerMs);
    bucket.updated = now;
    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }

  #add(key: string, now: number): Bucket {
    if (this.#buckets.size >= this.#maxKeys) this.#evict(now);
    const bucket = { tokens: this.#capacity, updated: now };
    this.#buckets.set(key, bucket);
    return bucket;
  }

  /** Drops buckets that have refilled (they carry no state); if none have, the earliest added. */
  #evict(now: number): void {
    for (const [key, bucket] of this.#buckets) {
      if (bucket.tokens + (now - bucket.updated) * this.#refillPerMs >= this.#capacity) this.#buckets.delete(key);
    }
    if (this.#buckets.size >= this.#maxKeys) this.#buckets.delete(this.#buckets.keys().next().value!);
  }
}
