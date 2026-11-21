import type { Preview } from '@storybook/react-vite';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { colorModeList, fixtureSystemId, presetList, tenantList, type ColorModePreference } from '@ds/tokens';
// Tenant design systems published on the platform, loaded by the dev server when this preview loads (see main.ts):
// a browser refresh shows tenants published since. Empty when the platform is not configured.
import platformCatalog from 'virtual:ds-platform-catalog';
import { fixtureTenantOf, injectPlatformStyle, selectedPlatformSystem, tenantToolbar } from '@ds/platform-client/browser';
import '@ds/react/styles.css';

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

// The platform tenants' web fonts and tokens.css, on the page like any built-in system's (Lit stories need them).
injectPlatformStyle(platformCatalog);
// One Tenant menu: the fixture tenants, then the tenants published on the platform.
const tenantMenu = tenantToolbar(platformCatalog, tenantList);
const platformSystems = platformCatalog.systems.map((s) => s.system);
// A tenant-scoped run (DS_SCOPE=tenant) offers only that tenant: no Theme menu, and nothing else in the Tenant menu.
const systems = tenantMenu.scoped ? platformSystems : [...builtInSystems, ...platformSystems];

const themeMenu: NonNullable<Preview['globalTypes']> = tenantMenu.scoped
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

const preview: Preview = {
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
    (Story, context) => {
      if (context.parameters.skipProvider) return <Story />;
      const theme = String(context.globals.theme ?? 'default');
      const tenant = context.globals.tenant;
      const mode = (context.globals.mode ?? 'light') as ColorModePreference;
      // A published tenant is a system of its own and wins; a fixture tenant (or one no longer published) is compiled over the preset.
      const system = selectedPlatformSystem(platformCatalog, tenant) ?? fixtureSystemId(fixtureTenantOf(tenant), theme);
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
