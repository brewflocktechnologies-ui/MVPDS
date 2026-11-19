import { describe, expect, it, vi } from 'vitest';
import { createTenantRegistry, mergeTenants, seedTenants, tenantForHost, tenantProblems, type Tenant } from '../src/tenants';

const initech: Tenant = { id: 'initech', host: 'initech.localhost', systemId: 'initech', name: 'Initech' };

describe('tenant registry', () => {
  it('stored records override the seed by id and add new tenants', () => {
    const acme = { ...seedTenants[1], systemId: 'acme' };
    const merged = mergeTenants(seedTenants, [acme, initech]);
    expect(merged.map((t) => t.id)).toEqual(['platform', 'acme', 'globex', 'initech']);
    expect(merged[1].systemId).toBe('acme');
  });

  it('resolves the host without port or case; unknown hosts get the platform tenant', () => {
    const tenants = mergeTenants(seedTenants, [initech]);
    expect(tenantForHost(tenants, 'Initech.LocalHost:3100').id).toBe('initech');
    expect(tenantForHost(tenants, 'evil.example').id).toBe('platform');
    expect(tenantForHost(tenants, null).id).toBe('platform');
  });

  it('caches the list for the TTL; invalidate reloads it', async () => {
    let clock = 0;
    const load = vi.fn(async () => [initech]);
    const registry = createTenantRegistry({ seed: seedTenants, load, ttlMs: 1000, now: () => clock });
    await registry.forHost('initech.localhost');
    await registry.all();
    expect(load).toHaveBeenCalledTimes(1);
    registry.invalidate();
    await registry.all();
    expect(load).toHaveBeenCalledTimes(2);
    clock = 1001;
    await registry.all();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('a failed load serves the last good registry (or the seed) and logs', async () => {
    const log = vi.fn();
    const load = vi.fn().mockResolvedValueOnce([initech]).mockRejectedValueOnce(new SyntaxError('bad json'));
    const registry = createTenantRegistry({ seed: seedTenants, load, ttlMs: 0, log });
    expect((await registry.forHost('initech.localhost')).id).toBe('initech');
    expect((await registry.forHost('initech.localhost')).id).toBe('initech');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('tenant records'), expect.any(SyntaxError));

    const empty = createTenantRegistry({ seed: seedTenants, load: () => Promise.reject(new Error('EACCES')), ttlMs: 0, log });
    expect((await empty.all()).map((t) => t.id)).toEqual(['platform', 'acme', 'globex']);
  });

  it('validates records: ids, hosts and names', () => {
    expect(tenantProblems(initech)).toEqual({});
    expect(Object.keys(tenantProblems({ ...initech, id: 'Acme Corp' }))).toEqual(['id']);
    for (const id of ['default', 'material3', 'acme--fluent2', 'fonts']) {
      expect(tenantProblems({ ...initech, id }).id, id).toMatch(/reserved/);
    }
    for (const host of ['initech.localhost:3000', 'http://x.localhost', '-x.localhost', 'x..localhost', 'X.localhost', 'a/b']) {
      expect(tenantProblems({ ...initech, host }).host, host).toBeDefined();
    }
    expect(tenantProblems({ ...initech, name: '' }).name).toBeDefined();
    expect(tenantProblems({ ...initech, name: 'A‮b' }).name).toBeDefined();
    expect(tenantProblems({ ...initech, systemId: '../x' }).systemId).toBeDefined();
  });
});
