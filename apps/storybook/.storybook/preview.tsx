import type { Preview } from '@storybook/react-vite';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { colorModeList, type ColorModePreference } from '@ds/tokens';
// Tenant design systems published on the platform, loaded by the dev server when this preview loads (see main.ts):
// a browser refresh shows tenants published since. Empty when the platform is not configured.
import platformCatalog from 'virtual:ds-platform-catalog';
import { createThemeMenuSync, injectPlatformStyle, previewSystem, tenantToolbar, themeGlobalType } from '@ds/platform-client/browser';
import { GLOBALS_UPDATED, SET_GLOBALS, UPDATE_GLOBALS } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';
import '@ds/react/styles.css';

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

// The platform tenants' web fonts and tokens.css, on the page like any built-in system's (Lit stories need them).
injectPlatformStyle(platformCatalog);
// One Tenant menu: Platform (the built-in Default), then the tenants published on the platform.
const tenantMenu = tenantToolbar(platformCatalog);
const platformSystems = platformCatalog.systems.map((s) => s.system);
// A tenant-scoped run (DS_SCOPE=tenant) offers only that tenant.
const systems = tenantMenu.scoped ? platformSystems : [...builtInSystems, ...platformSystems];

/**
 * The toolbar: Tenant, Theme (only the selected tenant's systems, and only when it has several) and Mode. The Theme menu
 * depends on the Tenant global, which a static `globalTypes` cannot express: the decorator below sends the matching
 * `globalTypes` to the manager whenever the Tenant changes.
 */
const globalTypesFor = (tenant: unknown): NonNullable<Preview['globalTypes']> => ({
  tenant: {
    description: 'Platform (the built-in default) or a tenant published on the platform (Studio)',
    toolbar: { title: 'Tenant', icon: 'users', items: tenantMenu.items, dynamicTitle: true },
  },
  ...themeGlobalType(platformCatalog, tenant),
  mode: {
    description: 'Colour mode (each design system defines light and dark values)',
    toolbar: {
      title: 'Mode',
      icon: 'mirror',
      items: colorModeList.map((m) => ({ value: m.id, title: m.label, icon: modeIcons[m.id] })),
      dynamicTitle: true,
    },
  },
});

const themeMenu = createThemeMenuSync({
  catalog: platformCatalog,
  channel: addons.getChannel(),
  events: { setGlobals: SET_GLOBALS, globalsUpdated: GLOBALS_UPDATED, updateGlobals: UPDATE_GLOBALS },
  initialTenant: tenantMenu.initial,
  globalTypesFor,
});

const preview: Preview = {
  globalTypes: globalTypesFor(tenantMenu.initial),
  // `theme` must be declared here: Storybook only accepts updates to globals it knows at start, and the Theme menu
  // itself (`globalTypes`) comes and goes with the selected tenant.
  initialGlobals: {
    tenant: tenantMenu.initial,
    theme: 'default',
    mode: 'light',
  },
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    // Accessibility panel (addon-a11y, axe-core): the WCAG 2.2 A/AA rules the embed e2e checks with AxeBuilder.
    // `test: 'error'` makes a violation fail the story when stories run as tests.
    a11y: {
      options: { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } },
      test: 'error',
    },
  },
  decorators: [
    (Story, context) => {
      const tenant = context.globals.tenant;
      // The Theme menu follows the Tenant menu at once (see `createThemeMenuSync`), not when the story has finished rendering.
      themeMenu.sync(context);
      if (context.parameters.skipProvider) return <Story />;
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
