/**
 * Embed platform configuration from the environment (pure; validated, never guessed):
 *
 *   PLATFORM_ORIGIN               This app's public origin: it serves the embed build and
 *                                 the panel, issues the tokens (`iss`) and is the only
 *                                 caller of the session endpoint. Default in development:
 *                                 http://localhost:3000. Required in production.
 *   EMBED_SIGNING_JWK             The current private Ed25519 JWK (JSON, with `kid`). From a
 *                                 secret manager; never committed. Required in production.
 *   EMBED_SIGNING_JWK_PREVIOUS    Optional: one JWK or a JSON array of JWKs still accepted
 *                                 for verification during a rotation (public parts only are used).
 *   TRUSTED_PROXY_HOPS            Number of trusted proxies in front of the app that append to
 *                                 X-Forwarded-For (0: none). Rate limits key on the address the
 *                                 outermost trusted proxy saw. With 0, every client shares one
 *                                 rate-limit bucket: set it in production behind a load balancer.
 *
 * Development only (`next dev`), or explicitly for the e2e production build:
 *   EMBED_ALLOW_LOCALHOST=1       accept http://localhost / 127.0.0.1 origins;
 *   EMBED_EPHEMERAL_SIGNING_KEY=1 generate a throwaway signing key at startup.
 * Never set either in a deployment.
 */
import { isValidOrigin } from '@ds/embed/origin';

type Env = Readonly<Record<string, string | undefined>>;
/** A JSON Web Key, as `createEmbedKeySet` takes it. */
export type Jwk = Record<string, unknown> & { kid?: string };

export interface EmbedConfig {
  origin: string;
  allowLocalhost: boolean;
  trustedHops: number;
  signing: { kind: 'env'; current: Jwk; previous: Jwk[] } | { kind: 'ephemeral' };
}

const isProduction = (env: Env) => env.NODE_ENV === 'production';

/** Local origins are accepted outside production, or when the e2e build opts in explicitly. */
export function embedAllowsLocalhost(env: Env): boolean {
  return !isProduction(env) || env.EMBED_ALLOW_LOCALHOST === '1';
}

/** The platform origin (where the loader, panel and API live). */
export function platformOrigin(env: Env): string {
  const origin = env.PLATFORM_ORIGIN ?? (isProduction(env) ? undefined : 'http://localhost:3000');
  if (!origin) throw new Error('[embed] PLATFORM_ORIGIN is required in production (e.g. https://app.example.com)');
  if (!isValidOrigin(origin, { allowLocalhost: embedAllowsLocalhost(env) })) {
    throw new Error(`[embed] PLATFORM_ORIGIN "${origin}" is not an exact https origin`);
  }
  return origin;
}

function parseJwk(name: string, value: unknown): Jwk {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`[embed] ${name} must be a JWK object`);
  return value as Jwk;
}

function parseJson(name: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Never echo the value: it is a private key.
    throw new Error(`[embed] ${name} is not valid JSON`);
  }
}

export function embedConfig(env: Env): EmbedConfig {
  const origin = platformOrigin(env);
  const hops = Number(env.TRUSTED_PROXY_HOPS ?? 0);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) throw new Error('[embed] TRUSTED_PROXY_HOPS must be an integer from 0 to 10');
  let signing: EmbedConfig['signing'];
  if (env.EMBED_SIGNING_JWK) {
    const current = parseJwk('EMBED_SIGNING_JWK', parseJson('EMBED_SIGNING_JWK', env.EMBED_SIGNING_JWK));
    if (typeof current.d !== 'string') throw new Error('[embed] EMBED_SIGNING_JWK must be a private JWK');
    const previousValue = env.EMBED_SIGNING_JWK_PREVIOUS ? parseJson('EMBED_SIGNING_JWK_PREVIOUS', env.EMBED_SIGNING_JWK_PREVIOUS) : [];
    const previous = (Array.isArray(previousValue) ? previousValue : [previousValue]).map((jwk) => parseJwk('EMBED_SIGNING_JWK_PREVIOUS', jwk));
    signing = { kind: 'env', current, previous };
  } else if (!isProduction(env) || env.EMBED_EPHEMERAL_SIGNING_KEY === '1') {
    signing = { kind: 'ephemeral' };
  } else {
    throw new Error('[embed] EMBED_SIGNING_JWK is required in production (a private Ed25519 JWK from your secret manager)');
  }
  return { origin, allowLocalhost: embedAllowsLocalhost(env), trustedHops: hops, signing };
}
