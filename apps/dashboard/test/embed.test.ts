import { afterEach, describe, expect, it } from 'vitest';
import { generateEmbedSigningKey, hashTenantSecret, matchTenantSecret } from '@ds/embed-auth';
import { embedAllowsLocalhost, embedConfig, platformOrigin } from '../src/server/embed/config';
import { createStudioEmbedRegistry, embedOwner } from '../src/server/embed/registry';
import { createEmbedSettingsService, MAX_EMBED_KEYS } from '../src/server/studio/embed-settings';
import { seedTenants, type Tenant } from '../src/tenants';
import { initech, tempStudio } from './helpers';

const prod = { NODE_ENV: 'production' };

describe('embed configuration', () => {
  it('development defaults: localhost origin, local origins allowed, an ephemeral key', () => {
    expect(embedConfig({ NODE_ENV: 'development' })).toEqual({
      origin: 'http://localhost:3000',
      allowLocalhost: true,
      trustedHops: 0,
      signing: { kind: 'ephemeral' },
    });
  });

  it('production refuses to start without a platform origin or a signing key, and allows no local origins', async () => {
    expect(() => embedConfig(prod)).toThrow(/PLATFORM_ORIGIN is required/);
    expect(() => embedConfig({ ...prod, PLATFORM_ORIGIN: 'https://app.example.com' })).toThrow(/EMBED_SIGNING_JWK is required/);
    expect(() => platformOrigin({ ...prod, PLATFORM_ORIGIN: 'http://localhost:3000' })).toThrow(/not an exact https origin/);
    expect(embedAllowsLocalhost(prod)).toBe(false);
    const { privateJwk } = await generateEmbedSigningKey('prod-2026-11');
    const config = embedConfig({ ...prod, PLATFORM_ORIGIN: 'https://app.example.com', EMBED_SIGNING_JWK: JSON.stringify(privateJwk), TRUSTED_PROXY_HOPS: '1' });
    expect(config).toMatchObject({ origin: 'https://app.example.com', allowLocalhost: false, trustedHops: 1, signing: { kind: 'env', previous: [] } });
  });

  it('the e2e production build opts in to local origins and an ephemeral key explicitly', () => {
    expect(embedConfig({ ...prod, PLATFORM_ORIGIN: 'http://127.0.0.1:3170', EMBED_ALLOW_LOCALHOST: '1', EMBED_EPHEMERAL_SIGNING_KEY: '1' })).toMatchObject({
      allowLocalhost: true,
      signing: { kind: 'ephemeral' },
    });
  });

  it('rejects malformed keys and hop counts without echoing secrets', async () => {
    const base = { ...prod, PLATFORM_ORIGIN: 'https://app.example.com' };
    expect(() => embedConfig({ ...base, EMBED_SIGNING_JWK: '{"d":"secret-material' })).toThrow(/^\[embed\] EMBED_SIGNING_JWK is not valid JSON$/);
    expect(() => embedConfig({ ...base, EMBED_SIGNING_JWK: '{"kty":"OKP","x":"abc"}' })).toThrow(/must be a private JWK/);
    const { privateJwk } = await generateEmbedSigningKey('current');
    const { privateJwk: old } = await generateEmbedSigningKey('previous');
    expect(embedConfig({ ...base, EMBED_SIGNING_JWK: JSON.stringify(privateJwk), EMBED_SIGNING_JWK_PREVIOUS: JSON.stringify([old]) }).signing).toMatchObject({
      previous: [{ kid: 'previous' }],
    });
    expect(() => embedConfig({ ...base, EMBED_SIGNING_JWK: JSON.stringify(privateJwk), TRUSTED_PROXY_HOPS: 'many' })).toThrow(/TRUSTED_PROXY_HOPS/);
  });
});

describe('embed registry backed by the Studio', () => {
  const own = (id: string): Tenant => ({ id, host: `${id}.localhost`, systemId: id, name: id });
  const fresh = (id: string): Tenant => ({ id, host: `${id}.localhost`, systemId: 'default', name: id });

  it('a system belongs to its only tenant, or to the tenant whose own id it is; a shared one to nobody', () => {
    const tenants = [...seedTenants, own('wonka'), fresh('newco')];
    expect(embedOwner(tenants, 'wonka')?.id).toBe('wonka');
    expect(embedOwner(tenants, 'acme--fluent2')?.id).toBe('acme');
    expect(embedOwner(tenants, 'default')).toBeUndefined(); // platform and newco share it
    expect(embedOwner([seedTenants[0]], 'default')?.id).toBe('platform');
  });

  let ctx: ReturnType<typeof tempStudio>;
  afterEach(() => ctx?.cleanup());

  it('serves Studio tenants with their stored origins and key hashes, and sees changes at once', async () => {
    ctx = tempStudio();
    const tenants = { all: async () => [...seedTenants, own('wonka'), fresh('newco')] };
    const registry = createStudioEmbedRegistry({ tenants, repository: ctx.repository, allowLocalhost: false });
    const service = createEmbedSettingsService({ repository: ctx.repository, allowLocalhost: true });
    expect(await registry.bySystem('wonka')).toEqual({ tenantId: 'wonka', systemId: 'wonka', allowedOrigins: [], keys: [] });

    await service.addOrigin(own('wonka'), 'https://shop.wonka.example');
    // A local origin stored in development never applies under a production policy.
    await service.addOrigin(own('wonka'), 'http://localhost:5555');
    const { id, secret } = await service.issueKey(own('wonka'));
    const tenant = (await registry.byId('wonka'))!;
    expect(tenant.allowedOrigins).toEqual(['https://shop.wonka.example']);
    expect(tenant.keys).toEqual([{ id, sha256: hashTenantSecret(secret) }]);
    expect(matchTenantSecret(tenant, secret)?.id).toBe(id);

    // A tenant on a shared system can't mint or open a panel.
    await service.issueKey(fresh('newco'));
    expect(await registry.byId('newco')).toBeUndefined();
    expect(await registry.bySystem('default')).toBeUndefined();
  });
});

describe('embed settings', () => {
  let ctx: ReturnType<typeof tempStudio>;
  afterEach(() => ctx?.cleanup());
  const tenant = { ...initech, systemId: 'initech' };

  it('origins: exact and unique; https only unless local origins are allowed', async () => {
    ctx = tempStudio();
    const service = createEmbedSettingsService({ repository: ctx.repository, allowLocalhost: false });
    await service.addOrigin(tenant, 'https://shop.example.com');
    await expect(service.addOrigin(tenant, 'https://shop.example.com')).rejects.toThrow(/already allowed/);
    for (const bad of ['http://shop.example.com', 'https://shop.example.com/', 'https://shop.example.com/path', 'https://*.example.com', 'http://localhost:3000', 'javascript:alert(1)']) {
      await expect(service.addOrigin(tenant, bad), bad).rejects.toThrow(/not an exact origin/);
    }
    await service.removeOrigin(tenant, 'https://shop.example.com');
    await expect(service.removeOrigin(tenant, 'https://shop.example.com')).rejects.toThrow(/not an allowed origin/);
    const local = createEmbedSettingsService({ repository: ctx.repository, allowLocalhost: true });
    await local.addOrigin(tenant, 'http://localhost:3000');
    expect((await local.get(tenant)).allowedOrigins).toEqual(['http://localhost:3000']);
  });

  it('keys: the secret is returned once and only its hash is stored; several can be active; revoke removes one', async () => {
    ctx = tempStudio();
    const service = createEmbedSettingsService({ repository: ctx.repository, allowLocalhost: false });
    const first = await service.issueKey(tenant);
    const second = await service.issueKey(tenant);
    expect(first.secret).toMatch(/^[\w-]{43}$/);
    const stored = JSON.stringify(await ctx.repository.getEmbedSettings('initech'));
    expect(stored).not.toContain(first.secret);
    expect(stored).not.toContain(second.secret);
    expect((await service.get(tenant)).keys.map((k) => k.id)).toEqual([first.id, second.id]);
    await service.revokeKey(tenant, first.id);
    expect((await service.get(tenant)).keys.map((k) => k.id)).toEqual([second.id]);
    await expect(service.revokeKey(tenant, first.id)).rejects.toThrow(/no active key/);
    for (let i = 1; i < MAX_EMBED_KEYS; i++) await service.issueKey(tenant);
    await expect(service.issueKey(tenant)).rejects.toThrow(/At most 5 keys/);
  });

  it('concurrent changes are serialised (locked read-modify-write): none is lost', async () => {
    ctx = tempStudio();
    const service = createEmbedSettingsService({ repository: ctx.repository, allowLocalhost: false });
    await Promise.all(Array.from({ length: 8 }, (_, i) => service.addOrigin(tenant, `https://shop${i}.example.com`)));
    expect((await service.get(tenant)).allowedOrigins).toHaveLength(8);
  });
});
