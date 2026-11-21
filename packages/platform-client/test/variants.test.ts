import { describe, expect, it } from 'vitest';
import type { DesignSystem } from '@ds/tokens';
import { findSystem } from '@ds/tokens/catalog';
import { catalogTenants, previewSystem, tenantSystems, tenantToolbar, themeToolbarItems, variantLabel } from '../src/browser';
import { fetchCatalog, type PlatformSystem } from '../src/catalog';
import { config, entry, platform, tenantFiles } from './helpers';

describe('fetchCatalog: several systems per tenant and the `default` flag', () => {
  const variant = (tenant: string, name: string, over: Record<string, unknown> = {}) =>
    entry(`${tenant}--high-contrast`, { label: `${name} - High contrast`, default: false, tenant: { id: tenant, name, host: `${tenant}.localhost` }, ...over });
  const files = { github: tenantFiles('github'), 'github--high-contrast': tenantFiles('github--high-contrast'), brewflock: tenantFiles('brewflock') };
  const scoped = (systems: unknown[]) => fetchCatalog(config({ scope: 'tenant', tenant: 'github' }), { fetch: platform({ systems }, files).fetch });

  it('accepts `default` (boolean, optional) on systems, ignores any other type, and keeps variant labels', async () => {
    const stub = platform({ systems: [entry('github', { default: true, label: 'GitHub' }), variant('github', 'GitHub'), entry('brewflock', { default: 'yes' })] }, files);
    const catalog = await fetchCatalog(config(), { fetch: stub.fetch });
    const byId = Object.fromEntries(catalog.systems.map((s) => [s.id, s]));
    expect(byId.github.default).toBe(true);
    expect(byId['github--high-contrast'].default).toBe(false);
    expect(byId['github--high-contrast'].label).toBe('GitHub - High contrast');
    expect(byId['github--high-contrast'].tenant?.id).toBe('github');
    expect('default' in byId.brewflock).toBe(false);
    expect(byId.github.label).toBe('GITHUB');
  });

  it('works without the flag anywhere (older platforms)', async () => {
    const catalog = await fetchCatalog(config(), { fetch: platform({ systems: [entry('github')] }, files).fetch });
    expect(catalog.status).toBe('ok');
    expect('default' in catalog.systems[0]).toBe(false);
  });

  it("scope tenant includes ALL of the tenant's systems and selects its default one", async () => {
    const own = await scoped([variant('github', 'GITHUB'), entry('github', { default: true }), entry('brewflock', { default: true })]);
    expect(own.systems.map((s) => s.id)).toEqual(['github', 'github--high-contrast']);
    expect(own.defaultSystem).toBe('github');
    expect(own.css).not.toContain('brewflock');
  });

  it('prefers the flagged default over the id, falls back to the id, then to the first', async () => {
    expect((await scoped([entry('github', { default: false }), variant('github', 'GITHUB', { default: true })])).defaultSystem).toBe('github--high-contrast');
    expect((await scoped([variant('github', 'GITHUB', { default: undefined }), entry('github')])).defaultSystem).toBe('github');
    expect((await scoped([variant('github', 'GITHUB', { default: undefined })])).defaultSystem).toBe('github--high-contrast');
  });
});

describe('the Theme selector and menu helpers', () => {
  const base = findSystem('default') as DesignSystem;
  const make = (id: string, tenantId: string, name: string, over: Partial<PlatformSystem> = {}): PlatformSystem => ({
    id,
    label: id,
    version: '1.0.0',
    kind: 'tenant',
    tenant: { id: tenantId, name, host: `${tenantId}.localhost` },
    system: { ...base, manifest: { ...base.manifest, id } },
    ...over,
  });
  const github = make('github', 'github', 'GitHub');
  const highContrast = make('github--high-contrast', 'github', 'GitHub', { label: 'GitHub - High contrast', default: false });
  const brewflock = make('brewflock', 'brewflock', 'Brewflock Tech');
  const systems = [brewflock, github, highContrast];

  it("prefers the platform's `default` flag for a tenant's default system, over the id", () => {
    expect(catalogTenants({ systems: [{ ...github, default: false }, { ...highContrast, default: true }] })).toEqual([{ id: 'github', name: 'GitHub', system: 'github--high-contrast' }]);
    expect(catalogTenants({ systems })).toEqual([
      { id: 'brewflock', name: 'Brewflock Tech', system: 'brewflock' },
      { id: 'github', name: 'GitHub', system: 'github' },
    ]);
  });

  it("lists a tenant's systems, default first, and nothing for Platform or an unknown tenant", () => {
    expect(tenantSystems({ systems: [highContrast, github] }, 'github').map((s) => s.id)).toEqual(['github', 'github--high-contrast']);
    expect(tenantSystems({ systems }, 'brewflock').map((s) => s.id)).toEqual(['brewflock']);
    expect(tenantSystems({ systems }, 'platform')).toEqual([]);
  });

  it('labels a system without the tenant prefix, and the default one "Default"', () => {
    expect(variantLabel(highContrast, false)).toBe('High contrast');
    expect(variantLabel(github, true)).toBe('Default');
    expect(variantLabel({ ...highContrast, label: 'Something else' }, false)).toBe('Something else');
  });

  it("the Theme menu holds only non-default systems of all tenants, titled '<Tenant> - <Variant>'; none when no tenant has variants", () => {
    expect(themeToolbarItems({ systems })).toEqual([{ value: 'github--high-contrast', title: 'GitHub - High contrast' }]);
    expect(themeToolbarItems({ systems: [brewflock, github] })).toEqual([]);
    expect(tenantToolbar({ systems, scope: 'all' }).items.map((i) => i.value)).toEqual(['default', 'brewflock', 'github']);
  });

  it("a preview uses the Theme value when it names a system of the selected tenant, else the tenant's default", () => {
    expect(previewSystem({ systems }, 'github', 'github--high-contrast')).toBe('github--high-contrast');
    expect(previewSystem({ systems }, 'github', undefined)).toBe('github');
    for (const theme of ['ghost', 'brewflock', 'default', '', 3, null]) expect(previewSystem({ systems }, 'github', theme), String(theme)).toBe('github');
    expect(previewSystem({ systems }, 'brewflock', 'github--high-contrast')).toBe('brewflock');
    expect(previewSystem({ systems }, 'default', 'github--high-contrast')).toBe('default');
    expect(previewSystem({ systems }, 'ghost', 'github--high-contrast')).toBe('default');
  });
});
