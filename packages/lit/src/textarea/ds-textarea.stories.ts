import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';

interface Args {
  label: string;
  hint: string;
  error: string;
  rows: number;
  disabled: boolean;
}

const meta = {
  title: 'Primitives/Textarea',
  component: 'ds-textarea',
  args: { label: 'Message', hint: 'Markdown is not supported.', error: '', rows: 3, disabled: false },
  render: ({ label, hint, error, rows, disabled }) =>
    html`<div class="story-stack">
      <ds-textarea label=${label} hint=${hint} error=${error} rows=${rows} ?disabled=${disabled}></ds-textarea>
    </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};
export const Invalid: Story = { args: { error: 'Write at least one sentence.' } };
export const Disabled: Story = { args: { disabled: true } };
