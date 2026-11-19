import { setCustomElementsManifest, type Preview } from '@storybook/web-components-vite';
import { getSystemMode, resolveMode } from '@ds/engine';
import { colorModeList, fixtureSystemId, presetList, tenantList, type ColorModePreference } from '@ds/tokens';
import { html } from 'lit';
import '@ds/tokens/css/all.css';
import '../src/define.ts';
import manifest from '../dist/custom-elements.json';
import './preview.css';

// Autodocs: attributes, properties, slots, events and parts from the manifest.
setCustomElementsManifest(manifest);

const modeIcons = { light: 'sun', dark: 'moon', system: 'browser' } as const satisfies Record<ColorModePreference, string>;

/** Same toolbar as the React Storybook: a preset, a fixture tenant over it, and a colour mode. */
const preview: Preview = {
  tags: ['autodocs'],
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
    // The compiled design system's tokens.css applies to `[data-ds-system][data-ds-mode]`.
    (story, { globals }) => {
      const system = fixtureSystemId(String(globals.tenant ?? 'platform'), String(globals.theme ?? 'default'));
      const mode = resolveMode((globals.mode ?? 'light') as ColorModePreference, getSystemMode());
      return html`<div class="ds-story" data-ds-system=${system} data-ds-mode=${mode}>${story()}</div>`;
    },
  ],
};

export default preview;
