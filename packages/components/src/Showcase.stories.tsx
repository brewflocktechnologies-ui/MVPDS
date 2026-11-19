import type { Meta, StoryObj } from '@storybook/react';
import { DesignSystemProvider } from '@ds/engine/react';
import { builtInSystems } from '@ds/tokens/catalog';
import {
  colorModes,
  fixtureSystemId,
  presetList,
  type ColorMode,
  type ColorModePreference,
  type PresetMeta,
} from '@ds/tokens';
import { Button } from './Button/Button';
import { Card } from './Card/Card';
import { Input } from './Input/Input';

function Specimen({ theme, mode }: { theme: PresetMeta; mode?: ColorMode }) {
  return (
    <section
      aria-label={mode ? `${theme.label} ${mode}` : theme.label}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--ds-spacing-l)',
        padding: 'var(--ds-spacing-xxl)',
        height: '100%',
      }}
    >
      <header>
        <h2>
          {theme.label}
          {mode ? ` · ${mode === 'light' ? 'Light' : 'Dark'}` : ''}
        </h2>
        <p style={{ margin: 0, color: 'var(--ds-color-foreground-3)', fontSize: 'var(--ds-font-size-200)' }}>
          {theme.description}
        </p>
      </header>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--ds-spacing-s)' }}>
        <Button variant="primary">Primary</Button>
        <Button>Secondary</Button>
        <Button variant="subtle">Subtle</Button>
        <Button disabled>Disabled</Button>
      </div>
      <Input label="Project name" placeholder="Apollo" hint="Visible to your whole workspace." />
      <Input label="Budget" defaultValue="abc" error="Enter a number." />
      <Card
        title="Quarterly summary"
        subtitle="Updated 5 minutes ago"
        actions={
          <Button size="small" variant="subtle">
            Share
          </Button>
        }
        footer={<Button variant="primary">Open</Button>}
      >
        Active users grew 18% while churn held steady.
      </Card>
    </section>
  );
}

const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(calc(var(--ds-spacing-xxxl) * 9), 1fr))',
  minHeight: '100vh',
} as const;

/**
 * The same three component implementations rendered under each preset at once.
 * Each column is its own local provider; only the canonical `--ds-*` values differ.
 */
function ThemesSideBySide({ tenant, mode }: { tenant: string; mode: ColorModePreference }) {
  return (
    <div style={grid}>
      {presetList.map((theme) => (
        <DesignSystemProvider key={theme.id} systems={builtInSystems} scope="local" system={fixtureSystemId(tenant, theme.id)} mode={mode}>
          <Specimen theme={theme} />
        </DesignSystemProvider>
      ))}
    </div>
  );
}

/** Every theme in both colour modes: 3 × 2 local providers. */
function LightAndDark({ tenant }: { tenant: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
      {presetList.flatMap((theme) =>
        colorModes.map((mode) => (
          <DesignSystemProvider key={`${theme.id}-${mode}`} systems={builtInSystems} scope="local" system={fixtureSystemId(tenant, theme.id)} mode={mode}>
            <Specimen theme={theme} mode={mode} />
          </DesignSystemProvider>
        )),
      )}
    </div>
  );
}

const meta = {
  title: 'Showcase/Themes side by side',
  component: ThemesSideBySide,
  parameters: { layout: 'fullscreen', skipProvider: true },
} satisfies Meta<typeof ThemesSideBySide>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ThemesSideBySideStory: Story = {
  name: 'Themes side by side',
  args: { tenant: 'platform', mode: 'light' },
  render: (args, context) => (
    <ThemesSideBySide
      tenant={(context.globals.tenant as string | undefined) ?? args.tenant}
      mode={((context.globals.mode as ColorModePreference | undefined) ?? args.mode) as ColorModePreference}
    />
  ),
};

export const LightAndDarkStory: Story = {
  name: 'Light and dark',
  args: { tenant: 'platform', mode: 'light' },
  render: (args, context) => (
    <LightAndDark tenant={(context.globals.tenant as string | undefined) ?? args.tenant} />
  ),
};
