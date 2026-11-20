/**
 * The embed auth API of this platform (`@ds/embed-auth`), one per server process.
 *
 * It lives on `globalThis` because Next may load this module more than once per
 * process (route handlers and pages are bundled separately), and the signing key,
 * the replay guard and the panel sessions must be the same for every endpoint.
 * Created on first use: configuration errors fail the request (and, through
 * instrumentation.ts, the server start), never the build.
 */
import { randomBytes } from 'node:crypto';
import {
  createEmbedAuthApi,
  createEmbedKeySet,
  forwardedForAddress,
  generateEmbedSigningKey,
  type EmbedAuthApi,
  type EmbedKeySet,
} from '@ds/embed-auth';
import { repository, tenantRegistry } from '../storage';
import { embedConfig, type EmbedConfig } from './config';
import { createStudioEmbedRegistry } from './registry';

const API = Symbol.for('mvpds.dashboard.embed-auth-api');
type Global = typeof globalThis & { [API]?: Promise<EmbedAuthApi> };

async function signingKeys(signing: EmbedConfig['signing']): Promise<EmbedKeySet> {
  if (signing.kind === 'env') return createEmbedKeySet(signing.current, signing.previous);
  const { privateJwk } = await generateEmbedSigningKey(`ephemeral-${randomBytes(6).toString('hex')}`);
  console.warn(
    `[embed] using an EPHEMERAL signing key (${privateJwk.kid}): tokens die with this process. Set EMBED_SIGNING_JWK for anything but local development and e2e.`,
  );
  return createEmbedKeySet(privateJwk);
}

async function createApi(): Promise<EmbedAuthApi> {
  const config = embedConfig(process.env);
  if (config.trustedHops === 0 && process.env.NODE_ENV === 'production') {
    console.warn('[embed] TRUSTED_PROXY_HOPS is 0: all clients share one rate-limit bucket. Set it to the number of proxies in front of the app.');
  }
  return createEmbedAuthApi({
    registry: createStudioEmbedRegistry({ tenants: tenantRegistry, repository, allowLocalhost: config.allowLocalhost }),
    issuer: config.origin,
    keys: await signingKeys(config.signing),
    panelOrigin: config.origin,
    // Without a trusted proxy there is no client address a route handler can trust: one shared bucket.
    addressOf: config.trustedHops > 0 ? forwardedForAddress({ trustedHops: config.trustedHops }) : () => 'direct',
    allowLocalhost: config.allowLocalhost,
    log: (event, detail) => console.info(`[embed] ${event}`, JSON.stringify(detail)),
  });
}

/** The process-wide embed auth API. A configuration error is cached too (it needs a restart to fix). */
export function embedApi(): Promise<EmbedAuthApi> {
  const global = globalThis as Global;
  return (global[API] ??= createApi());
}
