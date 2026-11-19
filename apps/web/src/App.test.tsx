import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DesignSystemProvider } from '@ds/engine';
import { themeList, tenantList } from '@ds/tokens';
import { App } from './App';

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DesignSystemProvider scope="document" storageKey="mvpds">
        <App />
      </DesignSystemProvider>
    </MemoryRouter>,
  );
}

describe('web app', () => {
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
    for (const t of themeList) expect(screen.getByTestId(`theme-option-${t.id}`)).toBeInTheDocument();
    for (const t of tenantList) expect(screen.getByTestId(`tenant-option-${t.id}`)).toBeInTheDocument();
  });

  it('switches theme on <html> when a theme option is clicked', () => {
    renderApp();
    expect(document.documentElement.dataset.dsTheme).toBe('default');
    fireEvent.click(screen.getByTestId('theme-option-material3'));
    expect(document.documentElement.dataset.dsTheme).toBe('material3');
    expect(screen.getByTestId('theme-option-material3')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('theme-option-fluent2'));
    expect(document.documentElement.dataset.dsTheme).toBe('fluent2');
  });

  it('switches tenant and updates the header name', () => {
    renderApp();
    fireEvent.click(screen.getByTestId('tenant-option-acme'));
    expect(document.documentElement.dataset.dsTenant).toBe('acme');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('Acme Corp');
  });

  it('navigates to settings and token inspector', () => {
    renderApp();
    fireEvent.click(screen.getByTestId('nav-settings'));
    expect(screen.getByTestId('page-settings')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('nav-tokens'));
    expect(screen.getByTestId('page-tokens')).toBeInTheDocument();
    expect(screen.getByTestId('token-row-color.brand.background')).toBeInTheDocument();
  });
});
