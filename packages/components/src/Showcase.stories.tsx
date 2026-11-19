import type { Meta, StoryObj } from '@storybook/react';
import { DesignSystemProvider } from '@ds/engine';
import { themeList, type TenantId } from '@ds/tokens';
import { Button } from './Button/Button';
import { Card } from './Card/Card';
import { Input } from './Input/Input';

/**
 * The same three component implementations rendered under each theme at once.
 * Each column is its own local provider; only the canonical `--ds-*` values differ.
 */
function ThemesSideBySide({ tenant }: { tenant: TenantId }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(calc(var(--ds-spacing-xxxl) * 9), 1fr))',
        minHeight: '100vh',
      }}
    >
      {themeList.map((theme) => (
        <DesignSystemProvider key={theme.id} scope="local" theme={theme.id} tenant={tenant}>
          <section
            aria-label={theme.label}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--ds-spacing-l)',
              padding: 'var(--ds-spacing-xxl)',
              height: '100%',
            }}
          >
            <header>
              <h2>{theme.label}</h2>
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
        </DesignSystemProvider>
      ))}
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
  args: { tenant: 'platform' },
  render: (args, context) => (
    <ThemesSideBySide tenant={((context.globals.tenant as TenantId | undefined) ?? args.tenant) as TenantId} />
  ),
};
