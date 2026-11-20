/**
 * A production server refuses to start with an unsafe configuration: `next start`
 * (the build the suite's web server made) is run with each configuration and must
 * exit non-zero with a `[startup]` message instead of serving.
 */
import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateEmbedSigningKey } from '@ds/embed-auth';
import { E2E_PORT, E2E_STORE_ROOT } from '../playwright.config';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = E2E_PORT + 2;

/** Runs `next start` with `env` and resolves with its exit code and output, or fails if it is still running after 60 s. */
function start(env: Record<string, string>): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(`pnpm exec next start -H 127.0.0.1 -p ${PORT}`, {
      cwd: APP,
      shell: true,
      env: { ...process.env, NODE_ENV: 'production', DS_STORE_ROOT: E2E_STORE_ROOT, ...env },
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`next start kept running:\n${output}`));
    }, 60_000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

test.describe.configure({ timeout: 180_000 });

test('production exits at start: the Studio on a real origin, test-only flags on a real origin, no proxy hop count', async () => {
  const { privateJwk } = await generateEmbedSigningKey('startup-check');
  const real = { PLATFORM_ORIGIN: 'https://app.example.com', TRUSTED_PROXY_HOPS: '1', EMBED_SIGNING_JWK: JSON.stringify(privateJwk) };
  for (const [what, env, message] of [
    ['the unauthenticated Studio', { ...real, STUDIO_ENABLED: '1', STUDIO_E2E_UNAUTHENTICATED: '1' }, /STUDIO_ENABLED=1 is refused in production/],
    ['a test-only flag', { ...real, EMBED_EPHEMERAL_SIGNING_KEY: '1' }, /test-only: refused in production/],
    ['no TRUSTED_PROXY_HOPS', { ...real, TRUSTED_PROXY_HOPS: '' }, /TRUSTED_PROXY_HOPS is required/],
  ] as const) {
    const { code, output } = await start(env);
    expect(code, what).not.toBe(0);
    expect(output, what).toMatch(/\[startup\]/);
    expect(output, what).toMatch(message);
    expect(output, what).not.toContain(privateJwk.d as string);
  }
});
