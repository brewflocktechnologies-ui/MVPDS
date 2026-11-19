import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { themeTokens, tenantOverrides } from '@ds/tokens';
import {
  colorModeInitScript,
  DesignSystemProvider,
  resolveTokens,
  resolveTokensDetailed,
  toCssVariables,
  useDesignSystem,
} from '../src';

describe('resolveTokens', () => {
  it('returns the theme unchanged for the platform tenant, per mode', () => {
    expect(resolveTokens('fluent2', 'platform')).toEqual(themeTokens.fluent2.light);
    expect(resolveTokens('fluent2', 'platform', 'dark')).toEqual(themeTokens.fluent2.dark);
  });

  it('layers the tenant overrides for the same mode on top of any theme', () => {
    const resolved = resolveTokens('material3', 'acme', 'dark');
    expect(resolved['color.brand.foreground']).toBe(tenantOverrides.acme.dark['color.brand.foreground']);
    expect(resolved['color.surface.canvas']).toBe(themeTokens.material3.dark['color.surface.canvas']);
    expect(resolved['radius.control']).toBe(themeTokens.material3.dark['radius.control']);
  });

  it('reports the source of each value', () => {
    const detailed = resolveTokensDetailed('default', 'globex', 'dark');
    expect(detailed.find((t) => t.name === 'color.brand.background')?.source).toBe('tenant');
    expect(detailed.find((t) => t.name === 'radius.control')?.source).toBe('theme');
    expect(detailed[0].cssVar).toMatch(/^--ds-/);
  });

  it('converts to CSS variables', () => {
    expect(toCssVariables({ 'color.brand.background': '#000000' })).toEqual({
      '--ds-color-brand-background': '#000000',
    });
  });
});

function Switcher() {
  const { theme, tenant, mode, modePreference, setTheme, setTenant, setModePreference } = useDesignSystem();
  return (
    <div>
      <span data-testid="state">{`${theme}/${tenant}/${modePreference}->${mode}`}</span>
      <button onClick={() => setTheme('material3')}>m3</button>
      <button onClick={() => setTenant('acme')}>acme</button>
      <button onClick={() => setModePreference('dark')}>dark</button>
      <button onClick={() => setModePreference('system')}>system</button>
    </div>
  );
}

/** Installs a controllable prefers-color-scheme media query. */
function mockSystemDark(initial: boolean) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mql));
  return (dark: boolean) => {
    mql.matches = dark;
    listeners.forEach((cb) => cb());
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('DesignSystemProvider', () => {
  it('applies tokens to <html> and switches theme, tenant and mode at runtime', () => {
    mockSystemDark(false);
    render(
      <DesignSystemProvider>
        <Switcher />
      </DesignSystemProvider>,
    );
    const html = document.documentElement;
    expect(html.dataset.dsTheme).toBe('default');
    expect(html.dataset.dsMode).toBe('light');
    expect(html.style.colorScheme).toBe('light');

    act(() => screen.getByText('m3').click());
    expect(html.dataset.dsTheme).toBe('material3');
    expect(html.style.getPropertyValue('--ds-radius-control')).toBe('9999px');

    act(() => screen.getByText('acme').click());
    act(() => screen.getByText('dark').click());
    expect(screen.getByTestId('state').textContent).toBe('material3/acme/dark->dark');
    expect(html.dataset.dsMode).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
    expect(html.style.getPropertyValue('--ds-color-surface-canvas')).toBe(
      themeTokens.material3.dark['color.surface.canvas'],
    );
    expect(html.style.getPropertyValue('--ds-color-brand-foreground')).toBe(
      tenantOverrides.acme.dark['color.brand.foreground'],
    );
  });

  it('system mode follows the OS preference live, without reload', () => {
    const setSystemDark = mockSystemDark(false);
    render(
      <DesignSystemProvider mode="system">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(document.documentElement.dataset.dsMode).toBe('light');
    act(() => setSystemDark(true));
    expect(document.documentElement.dataset.dsMode).toBe('dark');
    expect(screen.getByTestId('state').textContent).toContain('system->dark');
  });

  it('persists and restores the mode preference', () => {
    mockSystemDark(false);
    const { unmount } = render(
      <DesignSystemProvider storageKey="t">
        <Switcher />
      </DesignSystemProvider>,
    );
    act(() => screen.getByText('dark').click());
    expect(JSON.parse(window.localStorage.getItem('t')!).mode).toBe('dark');
    unmount();
    render(
      <DesignSystemProvider storageKey="t">
        <Switcher />
      </DesignSystemProvider>,
    );
    expect(screen.getByTestId('state').textContent).toContain('dark->dark');
  });

  it('scopes tokens to a wrapper in local mode', () => {
    const { container } = render(
      <DesignSystemProvider scope="local" theme="fluent2" mode="dark">
        <span>x</span>
      </DesignSystemProvider>,
    );
    const wrapper = container.querySelector('.ds-root') as HTMLElement;
    expect(wrapper.dataset.dsTheme).toBe('fluent2');
    expect(wrapper.dataset.dsMode).toBe('dark');
    expect(wrapper.style.getPropertyValue('--ds-color-surface-card')).toBe(themeTokens.fluent2.dark['color.surface.card']);
  });
});

describe('colorModeInitScript', () => {
  it('sets data attributes and color-scheme before React boots', () => {
    mockSystemDark(true);
    window.localStorage.setItem('boot', JSON.stringify({ theme: 'fluent2', tenant: 'acme', mode: 'system' }));
    new Function(colorModeInitScript('boot'))();
    const html = document.documentElement;
    expect(html.dataset.dsTheme).toBe('fluent2');
    expect(html.dataset.dsTenant).toBe('acme');
    expect(html.dataset.dsMode).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });
});
