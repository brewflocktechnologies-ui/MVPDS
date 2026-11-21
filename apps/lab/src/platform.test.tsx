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
  it('shows nothing extra without any platform tenant (a lab with no platform looks as before)', () => {
    renderApp(catalogOf({ status: 'disabled', systems: [], error: 'DS_CATALOG_TOKEN is not set' }));
    expect(screen.queryByTestId('platform-tenant-option-github')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Platform tenants' })).toBeNull();
    expect(screen.queryByTestId('catalog-notice')).toBeNull();
    expect(screen.getByTestId('theme-option-default')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Tenant' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Platform', 'Acme Corp', 'Globex']);
  });

  it('puts the published tenants in the one Tenant picker, after the fixture tenants, with their host and version on hover', () => {
    renderApp(catalogOf());
    // One picker: there is no second group for them.
    expect(screen.queryByRole('group', { name: 'Platform tenants' })).toBeNull();
    const picker = within(screen.getByRole('group', { name: 'Tenant' }));
    expect(picker.getAllByRole('button').map((b) => b.textContent)).toEqual(['Platform', 'Acme Corp', 'Globex', 'Brewflock Tech', 'GitHub']);
    expect(picker.getByTestId('platform-tenant-option-github')).toHaveAttribute('title', 'GitHub on github.localhost, version 1.0.0, published on the platform');
    expect(picker.getByTestId('platform-tenant-option-brewflock')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('theme-option-default')).toBeInTheDocument(); // the Theme picker stays
  });

  it('tells a published tenant from a fixture tenant with the same id (Acme after its first publish)', () => {
    renderApp(catalogOf({ systems: [tenantSystem('acme', 'Acme Corp')] }));
    const picker = within(screen.getByRole('group', { name: 'Tenant' }));
    expect(picker.getAllByRole('button').map((b) => b.textContent)).toEqual(['Platform', 'Acme Corp', 'Globex', 'Acme Corp (published)']);
    fireEvent.click(picker.getByTestId('platform-tenant-option-acme'));
    expect(document.documentElement.dataset.dsSystem).toBe('acme'); // the published system, not the fixture acme--default
    expect(picker.getByTestId('tenant-option-acme')).toHaveAttribute('aria-pressed', 'false');
  });

  it('lists them in the Settings page Tenant list too', () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('nav-settings'));
    fireEvent.click(screen.getByTestId('settings-platform-tenant-github'));
    expect(document.documentElement.dataset.dsSystem).toBe('github');
    expect(screen.getByTestId('settings-platform-tenant-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('settings-tenant-acme')).toHaveAttribute('aria-pressed', 'false');
  });

  it('selecting a platform tenant renders its design system and name, and unpresses the fixed pickers', () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('platform-tenant-option-github'));
    expect(document.documentElement.dataset.dsSystem).toBe('github');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('GitHub');
    expect(screen.getByTestId('platform-tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    for (const id of ['default', 'material3', 'fluent2']) expect(screen.getByTestId(`theme-option-${id}`)).toHaveAttribute('aria-pressed', 'false');
    for (const id of ['platform', 'acme', 'globex']) expect(screen.getByTestId(`tenant-option-${id}`)).toHaveAttribute('aria-pressed', 'false');
  });

  it('does not parse a platform tenant id as a fixture id: picking a preset or a fixture tenant from it starts from the defaults', () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('platform-tenant-option-github'));
    fireEvent.click(screen.getByTestId('theme-option-material3'));
    expect(document.documentElement.dataset.dsSystem).toBe('material3'); // platform tenant + preset, never "github"-derived
    expect(screen.getByTestId('platform-tenant-option-github')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('platform-tenant-option-brewflock'));
    fireEvent.click(screen.getByTestId('tenant-option-acme'));
    expect(document.documentElement.dataset.dsSystem).toBe('acme--default'); // over the Default preset, not "brewflock"
  });

  it('a platform pick and a preset pick in the same tick compose', () => {
    renderApp(catalogOf());
    act(() => {
      screen.getByTestId('platform-tenant-option-github').click();
      screen.getByTestId('theme-option-fluent2').click();
    });
    expect(document.documentElement.dataset.dsSystem).toBe('fluent2');
  });

  it('a tenant-scoped run offers only that tenant: no fixed theme or tenant pickers, and it is selected', () => {
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'github', mode: 'dark' }));
    renderApp(catalogOf({ scope: 'tenant', defaultSystem: 'github', systems: [tenantSystem('github', 'GitHub')] }));
    expect(screen.queryByTestId('theme-option-default')).toBeNull();
    expect(screen.queryByTestId('tenant-option-acme')).toBeNull();
    expect(screen.getByTestId('platform-tenant-option-github')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mode-option-dark')).toBeInTheDocument(); // light, dark and system stay available
    expect(document.documentElement.dataset.dsSystem).toBe('github');
  });

  it('the Token Inspector shows the selected platform tenant\'s tokens', () => {
    renderApp(catalogOf());
    fireEvent.click(screen.getByTestId('platform-tenant-option-github'));
    fireEvent.click(screen.getByTestId('nav-tokens'));
    expect(screen.getByTestId('page-tokens')).toBeInTheDocument();
    expect(screen.getByTestId('token-row-color.brand.background')).toBeInTheDocument();
  });
});

describe('catalogue notice', () => {
  it('explains an unavailable platform, with a note when the last good tenants are still shown', () => {
    renderApp(catalogOf({ status: 'error', systems: [], error: 'the platform rejected DS_CATALOG_TOKEN' }));
    expect(screen.getByTestId('catalog-notice')).toHaveTextContent('Platform tenants are unavailable: the platform rejected DS_CATALOG_TOKEN');
    expect(screen.getByRole('status')).toBeInTheDocument();
    cleanup();

    renderApp(catalogOf({ status: 'error', stale: true, error: 'could not connect (fetch failed); showing the last catalogue' }));
    expect(screen.getByTestId('catalog-notice')).toHaveTextContent('Showing the last tenants that loaded.');
    expect(screen.getByTestId('platform-tenant-option-github')).toBeInTheDocument(); // still selectable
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
    window.localStorage.setItem('mvpds', JSON.stringify({ system: 'material3', mode: 'dark' }));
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
