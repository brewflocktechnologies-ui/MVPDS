import type { Preview } from '@storybook/react';
import { DesignSystemProvider } from '@ds/engine';
import type { TenantId, ThemeId } from '@ds/tokens';
import '../src/styles/base.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'External design system rendered through the canonical layer',
      toolbar: {
        title: 'Theme',
        icon: 'paintbrush',
        items: [
          { value: 'default', title: 'Default' },
          { value: 'material3', title: 'Material 3' },
          { value: 'fluent2', title: 'Fluent 2' },
        ],
        dynamicTitle: true,
      },
    },
    tenant: {
      description: 'Tenant brand overrides layered on the theme',
      toolbar: {
        title: 'Tenant',
        icon: 'users',
        items: [
          { value: 'platform', title: 'Platform' },
          { value: 'acme', title: 'Acme Corp' },
          { value: 'globex', title: 'Globex' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'default',
    tenant: 'platform',
  },
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
  },
  decorators: [
    (Story, context) => {
      if (context.parameters.skipProvider) return <Story />;
      const theme = (context.globals.theme ?? 'default') as ThemeId;
      const tenant = (context.globals.tenant ?? 'platform') as TenantId;
      return (
        <DesignSystemProvider scope="local" theme={theme} tenant={tenant}>
          <div style={{ padding: 'var(--ds-spacing-xxl)', minHeight: '100vh' }}>
            <Story />
          </div>
        </DesignSystemProvider>
      );
    },
  ],
};

export default preview;
