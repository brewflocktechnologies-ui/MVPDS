import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { inactiveHint } from '../../../.storybook/a11y.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  label: string;
  hint: string;
  error: string;
  rows: number;
  disabled: boolean;
}

const meta = {
  title: 'Atoms/Textarea',
  component: 'ds-textarea',
  args: { label: 'Message', hint: 'Markdown is not supported.', error: '', rows: 3, disabled: false },
  render: (args) => html`<div class="story-stack"><ds-textarea ${props(args)}></ds-textarea></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};
export const Invalid: Story = { args: { error: 'Write at least one sentence.' } };
/** The hint of a disabled field is exempt from contrast (inactive control); the Accessibility panel skips it. */
export const Disabled: Story = { args: { disabled: true }, parameters: inactiveHint('ds-textarea') };
