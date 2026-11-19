import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { chatIcon } from '../base/icons.ts';
import type { ButtonSize, ButtonVariant } from './ds-button.ts';

interface Args {
  label: string;
  variant: ButtonVariant;
  size: ButtonSize;
  disabled: boolean;
  fullWidth: boolean;
}

const meta = {
  title: 'Primitives/Button',
  component: 'ds-button',
  args: { label: 'Button', variant: 'secondary', size: 'medium', disabled: false, fullWidth: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'subtle'] },
    size: { control: 'inline-radio', options: ['small', 'medium'] },
  },
  render: ({ label, variant, size, disabled, fullWidth }) =>
    html`<ds-button variant=${variant} size=${size} ?disabled=${disabled} ?full-width=${fullWidth}>${label}</ds-button>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

export const Variants: Story = {
  render: () => html`<div class="story-row">
    <ds-button variant="primary">Primary</ds-button>
    <ds-button variant="secondary">Secondary</ds-button>
    <ds-button variant="subtle">Subtle</ds-button>
  </div>`,
};

export const Sizes: Story = {
  render: () => html`<div class="story-stack">
    ${(['medium', 'small'] as const).map(
      (size) => html`<div class="story-row">
        <ds-button size=${size} variant="primary">Primary ${size}</ds-button>
        <ds-button size=${size}>Secondary ${size}</ds-button>
        <ds-button size=${size} variant="subtle">Subtle ${size}</ds-button>
      </div>`,
    )}
  </div>`,
};

export const Disabled: Story = {
  render: () => html`<div class="story-row">
    <ds-button variant="primary" disabled>Primary</ds-button>
    <ds-button disabled>Secondary</ds-button>
    <ds-button variant="subtle" disabled>Subtle</ds-button>
  </div>`,
};

export const WithIcon: Story = {
  render: () => html`<div class="story-row">
    <ds-button variant="primary"><span slot="icon">${chatIcon}</span>Start chat</ds-button>
    <ds-button><span slot="icon">${chatIcon}</span>Messages</ds-button>
  </div>`,
};
