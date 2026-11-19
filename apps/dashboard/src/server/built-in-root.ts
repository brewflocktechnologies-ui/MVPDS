/**
 * The built-in design systems compiled by @ds/tokens (`dist/ds`): the store used when
 * DS_STORE_ROOT is unset. Resolved through the package exports at build time
 * (next.config.ts passes it to the app as DS_BUILTIN_STORE_ROOT) and by the CLI scripts.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export function builtInStoreRoot(): string {
  return join(dirname(createRequire(import.meta.url).resolve('@ds/tokens/systems.json')), 'ds');
}
