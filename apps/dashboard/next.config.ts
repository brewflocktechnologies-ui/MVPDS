import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import { builtInStoreRoot, embedDistRoot } from './src/server/built-in-root';

const here = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = join(here, '..', '..');

const nextConfig: NextConfig = {
  // Workspace packages export TypeScript source.
  transpilePackages: ['@ds/embed', '@ds/embed-auth', '@ds/engine', '@ds/react', '@ds/token-compiler', '@ds/tokens'],
  // Workspace packages live outside this app: trace and bundle from the monorepo root.
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  env: { DS_BUILTIN_STORE_ROOT: builtInStoreRoot(), DS_EMBED_DIST_ROOT: embedDistRoot() },
  experimental: {
    serverActions: {
      // Same origin only: the Origin of a Server Action must equal its Host. No extra origins.
      allowedOrigins: [],
      // Studio uploads (a font is at most 2 MB, validated in the action). Next has no per-route
      // limit; proxy.ts rejects action POSTs early unless the Studio is on and the host registered.
      bodySizeLimit: '3mb',
    },
  },
  // `next dev` must not write files into the repo (it would generate AGENTS.md).
  agentRules: false,
};

export default nextConfig;
