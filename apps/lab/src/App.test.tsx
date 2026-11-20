import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { colorModeList, contrastPairs, presetList, tenantList } from '@ds/tokens';
import { App } from './App';

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DesignSystemProvider systems={builtInSystems} scope="document" storageKey="mvpds">
        <App />
      </DesignSystemProvider>
    </MemoryRouter>,
  );
}

describe('lab app', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
  });

  it('renders the dashboard with header switchers', () => {
    renderApp();
    expect(screen.getByTestId('page-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('primary-action')).toBeInTheDocument();
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('Platform');
    for (const t of presetList) expect(screen.getByTestId(`theme-option-${t.id}`)).toBeInTheDocument();
    for (const t of tenantList) expect(screen.getByTestId(`tenant-option-${t.id}`)).toBeInTheDocument();
  });

  it('switches the design system on <html> when a theme option is clicked', () => {
    renderApp();
    expect(document.documentElement.dataset.dsSystem).toBe('default');
    fireEvent.click(screen.getByTestId('theme-option-material3'));
    expect(document.documentElement.dataset.dsSystem).toBe('material3');
    expect(screen.getByTestId('theme-option-material3')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('theme-option-fluent2'));
    expect(document.documentElement.dataset.dsSystem).toBe('fluent2');
  });

  it('theme and tenant picked in the same tick compose (no stale selection)', () => {
    renderApp();
    // One act() = no re-render between the clicks, as with a script or a very fast double pick.
    act(() => {
      screen.getByTestId('theme-option-fluent2').click();
      screen.getByTestId('tenant-option-acme').click();
    });
    expect(document.documentElement.dataset.dsSystem).toBe('acme--fluent2');
  });

  it('switches tenant and updates the header name', () => {
    renderApp();
    fireEvent.click(screen.getByTestId('theme-option-fluent2'));
    fireEvent.click(screen.getByTestId('tenant-option-acme'));
    // Tenant × preset compiles to one design system: acme over Fluent 2.
    expect(document.documentElement.dataset.dsSystem).toBe('acme--fluent2');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('Acme Corp');
    expect(screen.getByTestId('theme-option-fluent2')).toHaveAttribute('aria-pressed', 'true');
  });

  it('navigates to settings and token inspector', () => {
    renderApp();
    fireEvent.click(screen.getByTestId('nav-settings'));
    expect(screen.getByTestId('page-settings')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('nav-tokens'));
    expect(screen.getByTestId('page-tokens')).toBeInTheDocument();
    expect(screen.getByTestId('token-row-color.brand.background')).toBeInTheDocument();
  });

  it('renders a mode switcher with light, dark and system options', () => {
    renderApp();
    for (const m of colorModeList) expect(screen.getByTestId(`mode-option-${m.id}`)).toBeInTheDocument();
    // Default preference is "system"; jsdom has no matchMedia, so it resolves to light.
    expect(screen.getByTestId('mode-option-system')).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset.dsMode).toBe('light');
  });

  it('switches colour mode on <html> when a mode option is clicked', () => {
    renderApp();
    fireEvent.click(screen.getByTestId('mode-option-dark'));
    expect(document.documentElement.dataset.dsMode).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(screen.getByTestId('mode-option-dark')).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(window.localStorage.getItem('mvpds') ?? '{}').mode).toBe('dark');
    fireEvent.click(screen.getByTestId('mode-option-light'));
    expect(document.documentElement.dataset.dsMode).toBe('light');
  });

  it('offers a colour mode picker in Settings', () => {
    renderApp('/settings');
    for (const m of colorModeList) {
      expect(screen.getByTestId(`settings-mode-${m.id}`)).toHaveTextContent(m.label);
    }
    fireEvent.click(screen.getByTestId('settings-mode-dark'));
    expect(document.documentElement.dataset.dsMode).toBe('dark');
    expect(screen.getByTestId('settings-mode-dark')).toHaveAttribute('aria-pressed', 'true');
  });

  it('token inspector resolves for the current mode and lists contrast checks', () => {
    renderApp('/tokens');
    expect(screen.getByTestId('inspector-mode')).toHaveTextContent('Light');
    const lightFg = screen.getByTestId('token-value-color.foreground.1').textContent;
    fireEvent.click(screen.getByTestId('mode-option-dark'));
    expect(screen.getByTestId('inspector-mode')).toHaveTextContent('Dark');
    expect(screen.getByTestId('token-value-color.foreground.1').textContent).not.toBe(lightFg);
    contrastPairs.forEach((_, i) => expect(screen.getByTestId(`contrast-row-${i}`)).toBeInTheDocument());
  });
});
