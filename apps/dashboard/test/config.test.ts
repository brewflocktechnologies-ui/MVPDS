import { describe, expect, it } from 'vitest';
import { join, resolve } from 'node:path';
import { storageConfig, studioEnabled } from '../src/server/config';

describe('config', () => {
  it('the Studio is off unless STUDIO_ENABLED is exactly 1', () => {
    expect(studioEnabled({})).toBe(false);
    expect(studioEnabled({ STUDIO_ENABLED: 'true' })).toBe(false);
    expect(studioEnabled({ STUDIO_ENABLED: '1' })).toBe(true);
  });

  it('the Studio repository sits beside the store root; fonts live under it', () => {
    const root = resolve('data', 'ds');
    expect(storageConfig({ DS_STORE_ROOT: 'data/ds' }, undefined)).toEqual({
      storeRoot: root,
      studioRoot: resolve('data', 'studio'),
      fontsRoot: join(root, 'fonts'),
    });
    expect(storageConfig({ STUDIO_DATA_ROOT: 'elsewhere' }, root).studioRoot).toBe(resolve('elsewhere'));
    expect(() => storageConfig({}, undefined)).toThrow(/set DS_STORE_ROOT/);
  });
});
