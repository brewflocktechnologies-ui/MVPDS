import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';

interface Args {
  label: string;
  hint: string;
  error: string;
  placeholder: string;
  required: boolean;
  disabled: boolean;
}

const meta = {
  title: 'Primitives/Input',
  component: 'ds-input',
  args: { label: 'Email', hint: 'We never share it.', error: '', placeholder: 'name@example.com', required: false, disabled: false },
  render: ({ label, hint, error, placeholder, required, disabled }) =>
    html`<div class="story-stack">
      <ds-input label=${label} hint=${hint} error=${error} placeholder=${placeholder} ?required=${required} ?disabled=${disabled}></ds-input>
    </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};
export const Invalid: Story = { args: { error: 'Enter a valid email address.' } };
export const Required: Story = { args: { required: true } };
export const Disabled: Story = { args: { disabled: true } };
