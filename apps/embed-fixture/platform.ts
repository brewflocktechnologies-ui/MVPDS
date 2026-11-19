/**
 * "Our origin"'s embed auth, configured for the fixture: two tenants, the
 * test-only platform signing key, and the API from `@ds/embed-auth`.
 *
 * Production loads tenants from the platform database and the signing key
 * from a secret manager; nothing here is a real secret.
 */
import { readFileSync } from 'node:fs';
import { createEmbedAuthApi, createEmbedKeySet, hashTenantSecret, InMemoryEmbedTenantRegistry, TokenBucketLimiter, type EmbedAuthApi } from '@ds/embed-auth';
import type { JWK } from 'jose';
import { CDN_ORIGIN, HOST_ORIGIN } from './ports';

/** acme's tenant secret, test only. Lives in the tenant's backend (`host-backend.ts`); the platform keeps its hash. */
export const ACME_TENANT_SECRET = 'fixture-acme-tenant-secret-test-only-0123456789';
/** A second origin acme allows: a token minted for it must not work on `HOST_ORIGIN`. */
export const ACME_OTHER_ORIGIN = 'https://acme.example';
export const ISSUER = CDN_ORIGIN;

export const fixtureTenants = () => [
  {
    tenantId: 'acme',
    systemId: 'acme--fluent2',
    allowedOrigins: [HOST_ORIGIN, ACME_OTHER_ORIGIN],
    keys: [{ id: 'acme-fixture', sha256: hashTenantSecret(ACME_TENANT_SECRET) }],
  },
  {
    tenantId: 'globex',
    systemId: 'globex--material3',
    allowedOrigins: ['https://globex.example'],
    keys: [{ id: 'globex-fixture', sha256: hashTenantSecret('fixture-globex-tenant-secret-test-only') }],
  },
];

/** The test-only private JWK; e2e tests also read it to forge expired or mis-bound tokens. */
export const fixtureSigningJwk = (): JWK =>
  JSON.parse(readFileSync(new URL('./fixtures/platform-signing-key.test-only.json', import.meta.url), 'utf8')) as JWK;

export async function createFixturePlatform(): Promise<EmbedAuthApi> {
  return createEmbedAuthApi({
    registry: new InMemoryEmbedTenantRegistry(fixtureTenants()),
    issuer: ISSUER,
    keys: await createEmbedKeySet(fixtureSigningJwk()),
    panelOrigin: CDN_ORIGIN,
    limiter: new TokenBucketLimiter({ capacity: 30, refillPerSecond: 2 }),
  });
}
