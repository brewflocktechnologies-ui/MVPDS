/**
 * "Our origin"'s embed auth, configured for the fixture: three tenants, the
 * test-only platform signing key, and the API from `@ds/embed-auth`.
 *
 * Production loads tenants from the platform database and the signing key
 * from a secret manager; nothing here is a real secret. Local origins are
 * allowed only because this is a development fixture (`allowLocalhost`).
 */
import { readFileSync } from 'node:fs';
import {
  createEmbedAuthApi,
  createEmbedKeySet,
  forwardedForAddress,
  hashTenantSecret,
  InMemoryEmbedTenantRegistry,
  TokenBucketLimiter,
  type EmbedAuthApi,
} from '@ds/embed-auth';
import type { JWK } from 'jose';
import { FONT_SYSTEM } from './font-system';
import { CDN_ORIGIN, HOST_ORIGIN } from './ports';

/**
 * Tenant secrets, test only. They live in the tenants' backends
 * (`host-backend.ts`); the platform keeps only their hashes.
 */
export const TENANT_SECRETS = {
  acme: 'fixture-acme-tenant-secret-test-only-0123456789',
  fontdemo: 'fixture-fontdemo-tenant-secret-test-only-0123456789',
} as const;
export type FixtureTenant = keyof typeof TENANT_SECRETS;
export const ACME_TENANT_SECRET = TENANT_SECRETS.acme;
/** A second origin acme allows: a token minted for it must not work on `HOST_ORIGIN`. */
export const ACME_OTHER_ORIGIN = 'https://acme.example';
export const ISSUER = CDN_ORIGIN;

const key = (tenant: string, secret: string) => [{ id: `${tenant}-fixture`, sha256: hashTenantSecret(secret) }];

export const fixtureTenants = () => [
  { tenantId: 'acme', systemId: 'acme--fluent2', allowedOrigins: [HOST_ORIGIN, ACME_OTHER_ORIGIN], keys: key('acme', TENANT_SECRETS.acme) },
  { tenantId: 'globex', systemId: 'globex--material3', allowedOrigins: ['https://globex.example'], keys: key('globex', 'fixture-globex-tenant-secret-test-only') },
  { tenantId: 'fontdemo', systemId: FONT_SYSTEM, allowedOrigins: [HOST_ORIGIN], keys: key('fontdemo', TENANT_SECRETS.fontdemo) },
];

/** The test-only private JWK (kid `test-only-…`, refused in production); e2e tests also read it to forge tokens. */
export const fixtureSigningJwk = (): JWK =>
  JSON.parse(readFileSync(new URL('./fixtures/platform-signing-key.test-only.json', import.meta.url), 'utf8')) as JWK;

export async function createFixturePlatform(): Promise<EmbedAuthApi> {
  return createEmbedAuthApi({
    registry: new InMemoryEmbedTenantRegistry(fixtureTenants(), { allowLocalhost: true }),
    issuer: ISSUER,
    keys: await createEmbedKeySet(fixtureSigningJwk()),
    panelOrigin: CDN_ORIGIN,
    allowLocalhost: true,
    // cdn-server.ts sets X-Forwarded-For to the socket address, like a trusted proxy.
    addressOf: forwardedForAddress(),
    limits: {
      authFailuresPerAddress: new TokenBucketLimiter({ capacity: 20, refillPerSecond: 1 }),
      mintsPerKey: new TokenBucketLimiter({ capacity: 600, refillPerSecond: 20 }),
    },
  });
}
