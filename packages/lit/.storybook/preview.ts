import { setCustomElementsManifest, type Preview } from '@storybook/web-components-vite';
import { getSystemMode, resolveMode } from '@ds/engine';
import { colorModeList, fixtureSystemId, presetList, tenantList, type ColorModePreference } from '@ds/tokens';
import { html } from 'lit';
// Tenant design systems published on the platform, loaded by the dev server when this preview loads (see main.ts):
// a browser refresh shows tenants published since. Empty when the platform is not configured.
import platformCatalog from 'virtual:ds-platform-catalog';
import { fixtureTenantOf, injectPlatformStyle, selectedPlatformSystem, tenantToolbar } from '@ds/platform-client/browser';
import '@ds/tokens/css/all.css';
import '../src/define.ts';
import manifest from '../dist/custom-elements.json';
import './preview.css';

// Autodocs: attributes, properties, slots, events and parts from the manifest.
setCustomElementsManifest(manifest);

// The platform tenants' web fonts and tokens.css, on the page like any built-in system's: the decorator below
// only sets `data-ds-system`, so a tenant's values must be there to match it.
injectPlatformStyle(platformCatalog);
// One Tenant menu: the fixture tenants, then the tenants published on the platform.
const tenantMenu = tenantToolbar(platformCatalog, tenantList);

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

// A tenant-scoped run (DS_SCOPE=tenant) offers only that tenant: no Theme menu, and nothing else in the Tenant menu.
const themeMenu = tenantMenu.scoped
  ? {}
  : {
      theme: {
        description: 'Preset design system rendered through the canonical layer',
        toolbar: {
          title: 'Theme',
          icon: 'paintbrush',
          items: presetList.map((p) => ({ value: p.id, title: p.label })),
          dynamicTitle: true,
        },
      },
    };

/** Same toolbar as the React Storybook: a preset, a tenant (fixture or published on the platform), and a colour mode. */
const preview: Preview = {
  tags: ['autodocs'],
  globalTypes: {
    ...themeMenu,
    tenant: {
      description: 'Fixture tenant compiled over the preset, or a tenant published on the platform (Studio)',
      toolbar: { title: 'Tenant', icon: 'users', items: tenantMenu.items, dynamicTitle: true },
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
    theme: 'default',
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
      // A published tenant is a system of its own and wins; a fixture tenant (or one no longer published) is compiled over the preset.
      const system = selectedPlatformSystem(platformCatalog, globals.tenant) ?? fixtureSystemId(fixtureTenantOf(globals.tenant), String(globals.theme ?? 'default'));
      const mode = resolveMode((globals.mode ?? 'light') as ColorModePreference, getSystemMode());
      return html`${platformCatalog.status === 'error' ? html`<p role="status" class="ds-story-notice">Platform tenants are unavailable: ${platformCatalog.error}</p>` : ''}
        <div class="ds-story" data-ds-system=${system} data-ds-mode=${mode}>${story()}</div>`;
    },
  ],
};

export default preview;
