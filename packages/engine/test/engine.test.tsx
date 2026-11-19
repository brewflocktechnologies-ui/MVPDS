import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { themeTokens, tenantOverrides } from '@ds/tokens';
import {
  DesignSystemProvider,
  resolveTokens,
  resolveTokensDetailed,
  toCssVariables,
  useDesignSystem,
} from '../src';

describe('resolveTokens', () => {
  it('returns the theme unchanged for the platform tenant', () => {
    expect(resolveTokens('fluent2', 'platform')).toEqual(themeTokens.fluent2);
  });

  it('layers tenant overrides on top of any theme', () => {
    const resolved = resolveTokens('material3', 'acme');
    expect(resolved['color.brand.background']).toBe(tenantOverrides.acme['color.brand.background']);
    expect(resolved['radius.control']).toBe(themeTokens.material3['radius.control']);
  });

  it('reports the source of each value', () => {
    const detailed = resolveTokensDetailed('default', 'globex');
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
  const { theme, tenant, setTheme, setTenant } = useDesignSystem();
  return (
    <div>
      <span data-testid="state">{`${theme}/${tenant}`}</span>
      <button onClick={() => setTheme('material3')}>m3</button>
      <button onClick={() => setTenant('acme')}>acme</button>
    </div>
  );
}

describe('DesignSystemProvider', () => {
  it('applies tokens to <html> and switches at runtime', () => {
    render(
      <DesignSystemProvider>
        <Switcher />
      </DesignSystemProvider>,
    );
    const html = document.documentElement;
    expect(html.dataset.dsTheme).toBe('default');
    expect(html.style.getPropertyValue('--ds-radius-control')).toBe(themeTokens.default['radius.control']);

    act(() => screen.getByText('m3').click());
    expect(html.dataset.dsTheme).toBe('material3');
    expect(html.style.getPropertyValue('--ds-radius-control')).toBe('9999px');

    act(() => screen.getByText('acme').click());
    expect(screen.getByTestId('state').textContent).toBe('material3/acme');
    expect(html.style.getPropertyValue('--ds-color-brand-background')).toBe(
      tenantOverrides.acme['color.brand.background'],
    );
  });

  it('scopes tokens to a wrapper in local mode', () => {
    const { container } = render(
      <DesignSystemProvider scope="local" theme="fluent2">
        <span>x</span>
      </DesignSystemProvider>,
    );
    const wrapper = container.querySelector('.ds-root') as HTMLElement;
    expect(wrapper.dataset.dsTheme).toBe('fluent2');
    expect(wrapper.style.getPropertyValue('--ds-radius-control')).toBe('4px');
  });
});
