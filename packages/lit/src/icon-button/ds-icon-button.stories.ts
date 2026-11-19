import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { closeIcon } from '../base/icons.ts';
import type { ButtonSize, ButtonVariant } from '../button/ds-button.ts';

interface Args {
  label: string;
  variant: ButtonVariant;
  size: ButtonSize;
  disabled: boolean;
}

const meta = {
  title: 'Primitives/Icon button',
  component: 'ds-icon-button',
  args: { label: 'Close', variant: 'secondary', size: 'medium', disabled: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'subtle'] },
    size: { control: 'inline-radio', options: ['small', 'medium'] },
  },
  render: ({ label, variant, size, disabled }) =>
    html`<ds-icon-button label=${label} variant=${variant} size=${size} ?disabled=${disabled}>${closeIcon}</ds-icon-button>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

export const Variants: Story = {
  render: () => html`<div class="story-row">
    ${(['primary', 'secondary', 'subtle'] as const).map(
      (variant) => html`<ds-icon-button label="Close (${variant})" variant=${variant}>${closeIcon}</ds-icon-button>`,
    )}
  </div>`,
};
