import type { Preview } from '@storybook/react-vite';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import { colorModeList, fixtureSystemId, presetList, tenantList, type ColorModePreference } from '@ds/tokens';
import '@ds/react/styles.css';

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Preset design system rendered through the canonical layer',
      toolbar: {
        title: 'Theme',
        icon: 'paintbrush',
        items: presetList.map((p) => ({ value: p.id, title: p.label })),
        dynamicTitle: true,
      },
    },
    tenant: {
      description: 'Fixture tenant compiled over the preset',
      toolbar: {
        title: 'Tenant',
        icon: 'users',
        items: tenantList.map((t) => ({ value: t.id, title: t.name })),
        dynamicTitle: true,
      },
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
    tenant: 'platform',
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
      const tenant = String(context.globals.tenant ?? 'platform');
      const mode = (context.globals.mode ?? 'light') as ColorModePreference;
      return (
        <DesignSystemProvider systems={builtInSystems} scope="local" system={fixtureSystemId(tenant, theme)} mode={mode}>
          <div style={{ padding: 'var(--ds-spacing-xxl)', minHeight: '100vh' }}>
            <Story />
          </div>
        </DesignSystemProvider>
      );
    },
  ],
};

export default preview;
