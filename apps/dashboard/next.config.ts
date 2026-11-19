import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const here = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = join(here, '..', '..');

/** The built-in design systems compiled by @ds/tokens (`dist/ds`), used when DS_STORE_ROOT is unset. */
const builtInStoreRoot = join(dirname(createRequire(import.meta.url).resolve('@ds/tokens/systems.json')), 'ds');

const nextConfig: NextConfig = {
  // Workspace packages export TypeScript source.
  transpilePackages: ['@ds/engine', '@ds/react', '@ds/token-compiler', '@ds/tokens'],
  // Workspace packages live outside this app: trace and bundle from the monorepo root.
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  env: { DS_BUILTIN_STORE_ROOT: builtInStoreRoot },
  // Studio uploads: a font is at most 2 MB (validated in the action); the default limit is 1 MB.
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
  // `next dev` must not write files into the repo (it would generate AGENTS.md).
  agentRules: false,
};

export default nextConfig;
