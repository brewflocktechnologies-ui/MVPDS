/**
 * Runtime configuration from the environment (shared by the app and the CLI scripts):
 *   DS_STORE_ROOT     the design-system store (also holds `fonts/`). Default: the
 *                     built-in systems compiled by @ds/tokens, read-only.
 *   STUDIO_DATA_ROOT  the Studio repository. Default: `studio/` beside the store root.
 *   STUDIO_ENABLED=1  turns the Studio on (dev and e2e set it; production is off by default).
 */
import { dirname, join, resolve } from 'node:path';

export interface StorageConfig {
  storeRoot: string;
  studioRoot: string;
  fontsRoot: string;
}

type Env = Readonly<Record<string, string | undefined>>;

export function studioEnabled(env: Env = process.env): boolean {
  return env.STUDIO_ENABLED === '1';
}

/** `builtInRoot` is the read-only store of built-in systems, used when DS_STORE_ROOT is unset. */
export function storageConfig(env: Env, builtInRoot: string | undefined): StorageConfig {
  const root = env.DS_STORE_ROOT ?? builtInRoot;
  if (!root) throw new Error('No design-system store: set DS_STORE_ROOT');
  // Runtime data directories, not code: keep the bundler's file tracing out of them.
  const storeRoot = resolve(/*turbopackIgnore: true*/ root);
  return {
    storeRoot,
    studioRoot: resolve(/*turbopackIgnore: true*/ env.STUDIO_DATA_ROOT ?? join(dirname(storeRoot), 'studio')),
    fontsRoot: join(/*turbopackIgnore: true*/ storeRoot, 'fonts'),
  };
}
