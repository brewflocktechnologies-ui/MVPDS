import { describe, expect, it } from 'vitest';
import { TokenBucketLimiter } from '../src';

describe('TokenBucketLimiter', () => {
  it('allows a burst up to capacity, then refills over time, per key', () => {
    let now = 0;
    const limiter = new TokenBucketLimiter({ capacity: 3, refillPerSecond: 2, now: () => now });
    expect([1, 2, 3, 4].map(() => limiter.take('a'))).toEqual([true, true, true, false]);
    expect(limiter.take('b')).toBe(true); // separate bucket
    now = 499;
    expect(limiter.take('a')).toBe(false);
    now = 500; // one token after 0.5 s at 2/s
    expect(limiter.take('a')).toBe(true);
    expect(limiter.take('a')).toBe(false);
    now = 60_000; // never above capacity
    expect([1, 2, 3, 4].map(() => limiter.take('a'))).toEqual([true, true, true, false]);
  });

  it('bounds memory: idle (full) buckets are dropped first', () => {
    let now = 0;
    const limiter = new TokenBucketLimiter({ capacity: 2, refillPerSecond: 1, now: () => now, maxKeys: 2 });
    limiter.take('busy');
    limiter.take('busy');
    limiter.take('idle');
    now = 1000; // 'idle' has refilled, 'busy' has not
    limiter.take('new');
    // 'busy' kept its (empty) state; 'idle' was evicted and starts full again.
    expect(limiter.take('busy')).toBe(true);
    expect(limiter.take('busy')).toBe(false);
  });

  it('rejects nonsensical settings', () => {
    expect(() => new TokenBucketLimiter({ capacity: 0, refillPerSecond: 1 })).toThrow();
    expect(() => new TokenBucketLimiter({ capacity: 1, refillPerSecond: 0 })).toThrow();
  });
});
