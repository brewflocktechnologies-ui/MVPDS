/**
 * Tenants published on the platform, as the lab shows them: a catalogue (normally loaded by the dev server)
 * is supplied through PlatformCatalogProvider, so no platform is needed here.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { PlatformCatalog, PlatformSystem } from '@ds/platform-client';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { App } from './App';
import { ensureTenantSelection, PlatformCatalogProvider } from './platform';

const base = builtInSystems.find((s) => s.manifest.id === 'default')!;
const tenantSystem = (id: string, name: string): PlatformSystem => ({
  id,
  label: name,
  version: '1.0.0',
  kind: 'tenant',
  tenant: { id, name, host: `${id}.localhost` },
  system: { ...base, manifest: { ...base.manifest, id, label: name } },
});

const catalogOf = (over: Partial<PlatformCatalog> = {}): PlatformCatalog => ({
  status: 'ok',
  warnings: [],
  platformUrl: 'http://localhost:3000',
  scope: 'all',
  systems: [tenantSystem('brewflock', 'Brewflock Tech'), tenantSystem('github', 'GitHub')],
  css: '',
  fetchedAt: '2026-11-21T10:00:00.000Z',
  ...over,
});

function renderApp(catalog: PlatformCatalog) {
  const systems = catalog.scope === 'tenant' ? catalog.systems.map((s) => s.system) : [...builtInSystems, ...catalog.systems.map((s) => s.system)];
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PlatformCatalogProvider catalog={catalog}>
        <DesignSystemProvider systems={systems} scope="document" storageKey="mvpds">
          <App />
        </DesignSystemProvider>
      </PlatformCatalogProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe('platform tenants in the lab', () => {
  const pickerNames = () => within(screen.getByRole('group', { name: 'Tenant' })).getAllByRole('button').map((b) => b.textContent);

  it('shows only Platform without any platform tenant (a lab with no platform looks as before)', () => {
    renderApp(catalogOf({ status: 'disabled', systems: [], error: 'DS_CATALOG_TOKEN is not set' }));
    expect(screen.queryByTestId('tenant-option-github')).toBeNull();
    expect(screen.queryByTestId('catalog-notice')).toBeNull();
    expect(pickerNames()).toEqual(['Platform']);
    expect(screen.getByTestId('tenant-option-platform')).toHaveAttribute('aria-pressed', 'true');
  });

  it('puts the published tenants in the one Tenant picker, after Platform, with their host and version on hover; there is no Theme picker', () => {
    renderApp(catalogOf());
    expect(pickerNames()).toEqual(['Platform', 'Brewflock Tech', 'GitHub']);
    expect(screen.queryByRole('group', { name: 'Theme' })).toBeNull();
    const picker = within(screen.getByRole('group', { name: 'Tenant' }));
    expect(picker.getByTestId('tenant-option-github')).toHaveAttribute('title', 'GitHub: github.localhost, version 1.0.0, published on the platform');
    expect(picker.getByTestId('tenant-option-brewflock')).toHaveAttribute('aria-pressed', 'false');
    expect(picker.getByTestId('tenant-option-platform')).toHaveAttribute('aria-pressed', 'true');
  });

  it('a published tenant with the id of a former fixture tenant (acme) is just that tenant', () => {
    renderApp(catalogOf({ systems: [tenantSystem('acme', 'Acme Corp')] }));
    expect(pickerNames()).toEqual(['Platform', 'Acme Corp']);
    fireEvent.click(screen.getByTestId('tenant-option-acme'));
    expect(document.documentElement.dataset.dsSystem).toBe('acme');
    expect(screen.getByTestId('tenant-option-acme')).toHaveAttribute('aria-pressed', 'true');
  });

  it('lists them in the Settings page Tenant list too', () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('nav-settings'));
    expect(screen.getByTestId('settings-tenant-platform')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('settings-tenant-github'));
    expect(document.documentElement.dataset.dsSystem).toBe('github');
    expect(screen.getByTestId('settings-tenant-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('settings-tenant-platform')).toHaveAttribute('aria-pressed', 'false');
  });

  it('selecting a tenant renders its design system and name, and unpresses Platform; Platform brings the default back', () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    expect(document.documentElement.dataset.dsSystem).toBe('github');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('GitHub');
    expect(screen.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('tenant-option-platform')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('tenant-option-platform'));
    expect(document.documentElement.dataset.dsSystem).toBe('default');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('Platform');
  });

  it('two picks in the same tick compose: the last tenant wins', () => {
    renderApp(catalogOf());
    act(() => {
      screen.getByTestId('tenant-option-github').click();
      screen.getByTestId('tenant-option-brewflock').click();
    });
    expect(document.documentElement.dataset.dsSystem).toBe('brewflock');
  });

  it("derives the tenant from the catalogue: a tenant's other system still shows that tenant, and picking the tenant selects its default system", () => {
    const variant = tenantSystem('github--high-contrast', 'GitHub');
    variant.tenant = { id: 'github', name: 'GitHub', host: 'github.localhost' };
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'github--high-contrast', mode: 'light' }));
    renderApp(catalogOf({ systems: [tenantSystem('github', 'GitHub'), variant] }));
    expect(pickerNames()).toEqual(['Platform', 'GitHub']); // one entry per tenant
    expect(document.documentElement.dataset.dsSystem).toBe('github--high-contrast');
    expect(screen.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('GitHub');
    fireEvent.click(screen.getByTestId('tenant-option-platform'));
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    expect(document.documentElement.dataset.dsSystem).toBe('github');
  });

  it('a tenant-scoped run offers only that tenant (no Platform), and it is selected', () => {
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'github', mode: 'dark' }));
    renderApp(catalogOf({ scope: 'tenant', defaultSystem: 'github', systems: [tenantSystem('github', 'GitHub')] }));
    expect(screen.queryByTestId('tenant-option-platform')).toBeNull();
    expect(pickerNames()).toEqual(['GitHub']);
    expect(screen.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mode-option-dark')).toBeInTheDocument(); // light, dark and system stay available
    expect(document.documentElement.dataset.dsSystem).toBe('github');
  });

  it("the Token Inspector shows the selected tenant's tokens", () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    fireEvent.click(screen.getByTestId('nav-tokens'));
    expect(screen.getByTestId('page-tokens')).toBeInTheDocument();
    expect(screen.getByTestId('inspector-tenant')).toHaveTextContent('GitHub');
    expect(screen.getByTestId('token-row-color.brand.background')).toBeInTheDocument();
  });
});

describe('the conditional Theme selector (a tenant with several systems)', () => {
  const variant = (): PlatformSystem => ({ ...tenantSystem('github--high-contrast', 'GitHub'), label: 'GitHub - High contrast', default: false, tenant: { id: 'github', name: 'GitHub', host: 'github.localhost' } });
  const twoSystems = () => catalogOf({ systems: [tenantSystem('brewflock', 'Brewflock Tech'), { ...tenantSystem('github', 'GitHub'), default: true }, variant()] });
  const themeNames = () => within(screen.getByRole('group', { name: 'Theme' })).getAllByRole('button').map((b) => b.textContent);

  it('is absent without a tenant that has several systems, and for a tenant with one system', () => {
    renderApp(catalogOf());
    expect(screen.queryByRole('group', { name: 'Theme' })).toBeNull();
    fireEvent.click(screen.getByTestId('tenant-option-brewflock'));
    expect(screen.queryByRole('group', { name: 'Theme' })).toBeNull();
  });

  it("shows the selected tenant's systems (Default, then the variant without its tenant prefix) only for that tenant", () => {
    renderApp(twoSystems());
    expect(screen.queryByRole('group', { name: 'Theme' })).toBeNull(); // Platform selected
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    expect(themeNames()).toEqual(['Default', 'High contrast']);
    expect(screen.getByTestId('theme-option-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('theme-option-github--high-contrast')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('tenant-option-brewflock'));
    expect(screen.queryByRole('group', { name: 'Theme' })).toBeNull();
  });

  it('selecting a theme switches the system and keeps the tenant; picking the tenant again selects its default', () => {
    renderApp(twoSystems());
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    fireEvent.click(screen.getByTestId('theme-option-github--high-contrast'));
    expect(document.documentElement.dataset.dsSystem).toBe('github--high-contrast');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('GitHub');
    expect(screen.getByTestId('tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('theme-option-github--high-contrast')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('tenant-option-brewflock'));
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    expect(document.documentElement.dataset.dsSystem).toBe('github');
  });

  it('composes with a tenant pick in the same tick: the last pick wins', () => {
    renderApp(twoSystems());
    fireEvent.click(screen.getByTestId('tenant-option-github'));
    act(() => {
      screen.getByTestId('theme-option-github--high-contrast').click();
      screen.getByTestId('tenant-option-brewflock').click();
    });
    expect(document.documentElement.dataset.dsSystem).toBe('brewflock');
  });

  it('is also in Settings, and the Token Inspector shows the system id', () => {
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'github', mode: 'light' }));
    renderApp(twoSystems());
    fireEvent.click(screen.getByTestId('nav-settings'));
    fireEvent.click(screen.getByTestId('settings-theme-github--high-contrast'));
    expect(document.documentElement.dataset.dsSystem).toBe('github--high-contrast');
    expect(screen.getByTestId('settings-theme-github--high-contrast')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('nav-tokens'));
    expect(screen.getByTestId('inspector-system')).toHaveTextContent('github--high-contrast');
  });

  it('a stored system the catalogue does not list (a removed variant) falls back to Default', () => {
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'github--gone', mode: 'light' }));
    renderApp(twoSystems());
    expect(document.documentElement.dataset.dsSystem).toBe('default');
    expect(screen.queryByRole('group', { name: 'Theme' })).toBeNull();
  });

  it('a tenant-scoped run with both systems shows the Theme selector and no Platform', () => {
    renderApp(catalogOf({ scope: 'tenant', defaultSystem: 'github', systems: [{ ...tenantSystem('github', 'GitHub'), default: true }, variant()] }));
    expect(pickerNames()).toEqual(['GitHub']);
    expect(themeNames()).toEqual(['Default', 'High contrast']);
    fireEvent.click(screen.getByTestId('theme-option-github--high-contrast'));
    expect(document.documentElement.dataset.dsSystem).toBe('github--high-contrast');
  });

  function pickerNames() {
    return within(screen.getByRole('group', { name: 'Tenant' })).getAllByRole('button').map((b) => b.textContent);
  }
});

describe('catalogue notice', () => {
  it('explains an unavailable platform, with a note when the last good tenants are still shown', () => {
    renderApp(catalogOf({ status: 'error', systems: [], error: 'the platform rejected DS_CATALOG_TOKEN' }));
    expect(screen.getByTestId('catalog-notice')).toHaveTextContent('Platform tenants are unavailable: the platform rejected DS_CATALOG_TOKEN');
    expect(screen.getByRole('status')).toBeInTheDocument();
    cleanup();

    renderApp(catalogOf({ status: 'error', stale: true, error: 'could not connect (fetch failed); showing the last catalogue' }));
    expect(screen.getByTestId('catalog-notice')).toHaveTextContent('Showing the last tenants that loaded.');
    expect(screen.getByTestId('tenant-option-github')).toBeInTheDocument(); // still selectable
  });

  it('lists skipped systems as plain text', () => {
    renderApp(catalogOf({ warnings: ['badcss: tokens.css contains something other than custom-property blocks'] }));
    expect(screen.getByTestId('catalog-notice')).toHaveTextContent('Skipped 1 platform system(s): badcss: tokens.css contains something other than custom-property blocks');
  });

  it('renders event text as text, never as markup', () => {
    renderApp(catalogOf({ status: 'error', systems: [], error: '<img src=x onerror="window.__xss=1">' }));
    expect(screen.getByTestId('catalog-notice').querySelector('img')).toBeNull();
    expect(screen.getByTestId('catalog-notice')).toHaveTextContent('<img src=x onerror="window.__xss=1">');
  });
});

describe('ensureTenantSelection', () => {
  const read = () => JSON.parse(window.localStorage.getItem('mvpds') ?? 'null');

  it('replaces a stored selection that is not allowed, keeping the stored mode', () => {
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'default', mode: 'dark' }));
    ensureTenantSelection('mvpds', ['github'], 'github');
    expect(read()).toEqual({ system: 'github', mode: 'dark' });
  });

  it('writes the default when nothing is stored, and leaves an allowed selection alone', () => {
    ensureTenantSelection('mvpds', ['github'], 'github');
    expect(read()).toEqual({ system: 'github' });
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'github', mode: 'light' }));
    ensureTenantSelection('mvpds', ['github', 'brewflock'], 'brewflock');
    expect(read()).toEqual({ system: 'github', mode: 'light' });
  });

  it('does nothing without a fallback, and survives corrupt storage', () => {
    ensureTenantSelection('mvpds', ['github'], undefined);
    expect(read()).toBeNull();
    window.localStorage.setItem('mvpds', '{broken');
    expect(() => ensureTenantSelection('mvpds', ['github'], 'github')).not.toThrow();
  });
});
