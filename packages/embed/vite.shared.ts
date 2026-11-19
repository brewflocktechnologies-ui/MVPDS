/**
 * Build settings shared by both embed builds.
 *
 * `@ds/tokens` modules have no side effects, but its package.json doesn't say
 * so yet (`"sideEffects": false` is a recommended follow-up there). Without
 * it, Rollup keeps e.g. the canonical token table in the loader just because
 * the module is imported for an id validator.
 */
import type { Rollup } from 'vite';

export const treeshake: Rollup.TreeshakingOptions = {
  moduleSideEffects: (id) => !/[\\/]packages[\\/]tokens[\\/]src[\\/]/.test(id),
};
