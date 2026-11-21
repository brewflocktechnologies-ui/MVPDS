import { setCustomElementsManifest, type Preview } from '@storybook/web-components-vite';
import { getSystemMode, resolveMode } from '@ds/engine';
import { colorModeList, type ColorModePreference } from '@ds/tokens';
import { html } from 'lit';
// Tenant design systems published on the platform, loaded by the dev server when this preview loads (see main.ts):
// a browser refresh shows tenants published since. Empty when the platform is not configured.
import platformCatalog from 'virtual:ds-platform-catalog';
import { injectPlatformStyle, previewSystem, tenantToolbar, themeToolbarItems } from '@ds/platform-client/browser';
import '@ds/tokens/css/all.css';
import '../src/define.ts';
import manifest from '../dist/custom-elements.json';
import './preview.css';

// Autodocs: attributes, properties, slots, events and parts from the manifest.
setCustomElementsManifest(manifest);

// The platform tenants' web fonts and tokens.css, on the page like any built-in system's: the decorator below
// only sets `data-ds-system`, so a tenant's values must be there to match it.
injectPlatformStyle(platformCatalog);
// One Tenant menu: Platform (the built-in Default), then the tenants published on the platform.
const tenantMenu = tenantToolbar(platformCatalog);
// The Theme menu lists the non-default systems of every published tenant ("GitHub - High contrast"): a global cannot
// depend on the Tenant global, so the decorator uses the value only when it names a system of the selected tenant.
const themeItems = themeToolbarItems(platformCatalog);

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

/** Same toolbar as the React Storybook: a tenant (Platform or published on the platform) and a colour mode. */
const preview: Preview = {
  tags: ['autodocs'],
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
    // The compiled design system's tokens.css applies to `[data-ds-system][data-ds-mode]`.
    (story, { globals }) => {
      // The Theme when it names a system of the selected tenant, else the tenant's default system (`default` for Platform,
      // and for a tenant no longer published): a stale Theme value falls back.
      const system = previewSystem(platformCatalog, globals.tenant, globals.theme);
      const mode = resolveMode((globals.mode ?? 'light') as ColorModePreference, getSystemMode());
      return html`${platformCatalog.status === 'error' ? html`<p role="status" class="ds-story-notice">Platform tenants are unavailable: ${platformCatalog.error}</p>` : ''}
        <div class="ds-story" data-ds-system=${system} data-ds-mode=${mode}>${story()}</div>`;
    },
  ],
};

export default preview;
