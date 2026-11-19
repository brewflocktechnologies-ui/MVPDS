/**
 * @ds/embed-auth: server-side only (Node crypto, private keys). Never import
 * it into browser code; the panel only calls the session endpoint.
 */
export { createEmbedAuthApi, EMBED_API_PATHS, JWKS_MAX_AGE_SECONDS, MAX_BODY_BYTES, type EmbedAuthApi, type EmbedAuthApiOptions, type EmbedSession } from './api';
export { createEmbedKeySet, EMBED_ALG, embedJwks, generateEmbedSigningKey, type EmbedKeySet, type EmbedPublicJwk, type EmbedSigningKey } from './keys';
export { TokenBucketLimiter, type RateLimiter, type TokenBucketOptions } from './rate-limit';
export { generateTenantSecret, hashTenantSecret, matchTenantSecret } from './secrets';
export { frameAncestorsFor, InMemoryEmbedTenantRegistry, parseEmbedTenants, type EmbedTenant, type EmbedTenantRegistry, type TenantKey } from './tenants';
export {
  EMBED_AUDIENCE,
  EMBED_CLOCK_TOLERANCE_SECONDS,
  EMBED_TOKEN_TTL_SECONDS,
  EMBED_TOKEN_TYPE,
  EmbedAuthError,
  mintEmbedToken,
  verifyEmbedToken,
  type EmbedAuthErrorCode,
  type EmbedClaims,
  type MintInput,
} from './token';
