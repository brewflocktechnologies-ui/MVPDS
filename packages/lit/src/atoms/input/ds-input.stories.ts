import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { inactiveHint } from '../../../.storybook/a11y.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  label: string;
  hint: string;
  error: string;
  placeholder: string;
  required: boolean;
  disabled: boolean;
}

const meta = {
  title: 'Atoms/Input',
  component: 'ds-input',
  args: { label: 'Email', hint: 'We never share it.', error: '', placeholder: 'name@example.com', required: false, disabled: false },
  render: (args) => html`<div class="story-stack"><ds-input ${props(args)}></ds-input></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};
export const Invalid: Story = { args: { error: 'Enter a valid email address.' } };
export const Required: Story = { args: { required: true } };
/** The hint of a disabled field is exempt from contrast (inactive control); the Accessibility panel skips it. */
export const Disabled: Story = { args: { disabled: true }, parameters: inactiveHint('ds-input') };
