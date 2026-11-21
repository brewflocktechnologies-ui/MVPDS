import type { Preview } from '@storybook/react-vite';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { colorModeList, type ColorModePreference } from '@ds/tokens';
// Tenant design systems published on the platform, loaded by the dev server when this preview loads (see main.ts):
// a browser refresh shows tenants published since. Empty when the platform is not configured.
import platformCatalog from 'virtual:ds-platform-catalog';
import { injectPlatformStyle, previewSystem, tenantToolbar, themeToolbarItems } from '@ds/platform-client/browser';
import '@ds/react/styles.css';

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

// The platform tenants' web fonts and tokens.css, on the page like any built-in system's (Lit stories need them).
injectPlatformStyle(platformCatalog);
// One Tenant menu: Platform (the built-in Default), then the tenants published on the platform.
const tenantMenu = tenantToolbar(platformCatalog);
// The Theme menu lists the non-default systems of every published tenant ("GitHub - High contrast"): a global cannot
// depend on the Tenant global, so the decorator uses the value only when it names a system of the selected tenant.
const themeItems = themeToolbarItems(platformCatalog);
const platformSystems = platformCatalog.systems.map((s) => s.system);
// A tenant-scoped run (DS_SCOPE=tenant) offers only that tenant.
const systems = tenantMenu.scoped ? platformSystems : [...builtInSystems, ...platformSystems];

const preview: Preview = {
  globalTypes: {
    tenant: {
      description: 'Platform (the built-in default) or a tenant published on the platform (Studio)',
      toolbar: { title: 'Tenant', icon: 'users', items: tenantMenu.items, dynamicTitle: true },
    },
    theme: {
      description: 'A non-default design system (theme) of a published tenant; applies when it belongs to the selected Tenant',
      toolbar: { title: 'Theme', icon: 'paintbrush', items: themeItems, dynamicTitle: true },
    },
    mode: {
      description: 'Colour mode (each design system defines light and dark values)',
      toolbar: {
        title: 'Mode',
        icon: 'mirror',
        items: colorModeList.map((m) => ({ value: m.id, title: m.label, icon: modeIcons[m.id] })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    tenant: tenantMenu.initial,
    mode: 'light',
  },
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
  },
  decorators: [
    (Story, context) => {
      if (context.parameters.skipProvider) return <Story />;
      const tenant = context.globals.tenant;
      const mode = (context.globals.mode ?? 'light') as ColorModePreference;
      // The Theme when it names a system of the selected tenant, else the tenant's default system (`default` for Platform,
      // and for a tenant no longer published): a stale Theme value falls back.
      const system = previewSystem(platformCatalog, tenant, context.globals.theme);
      return (
        <DesignSystemProvider systems={systems} scope="local" system={system} mode={mode}>
          <div style={{ padding: 'var(--ds-spacing-xxl)', minHeight: '100vh' }}>
            {platformCatalog.status === 'error' ? (
              <p role="status" style={{ color: 'var(--ds-color-status-warning-foreground)' }}>
                Platform tenants are unavailable: {platformCatalog.error}
              </p>
            ) : null}
            <Story />
          </div>
        </DesignSystemProvider>
      );
    },
  ],
};

export default preview;
