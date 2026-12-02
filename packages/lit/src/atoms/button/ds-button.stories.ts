import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { chatIcon } from '../../base/icons.ts';
import type { ButtonSize, ButtonVariant } from './ds-button.ts';
import { props, showcase } from '../../../.storybook/props.ts';

interface Args {
  label: string;
  variant: ButtonVariant;
  size: ButtonSize;
  disabled: boolean;
  fullWidth: boolean;
}

const meta = {
  title: 'Atoms/Button',
  component: 'ds-button',
  args: { label: 'Button', variant: 'secondary', size: 'medium', disabled: false, fullWidth: false },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'subtle'] },
    size: { control: 'inline-radio', options: ['small', 'medium'] },
  },
  // `label` is the slot text; every other control is a property of ds-button.
  render: (args) => html`<ds-button ${props(args)}>${args.label}</ds-button>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

export const Variants: Story = {
  parameters: showcase,
  render: () => html`<div class="story-row">
    <ds-button variant="primary">Primary</ds-button>
    <ds-button variant="secondary">Secondary</ds-button>
    <ds-button variant="subtle">Subtle</ds-button>
  </div>`,
};

export const Sizes: Story = {
  parameters: showcase,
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
  parameters: showcase,
  render: () => html`<div class="story-row">
    <ds-button variant="primary" disabled>Primary</ds-button>
    <ds-button disabled>Secondary</ds-button>
    <ds-button variant="subtle" disabled>Subtle</ds-button>
  </div>`,
};

export const WithIcon: Story = {
  parameters: showcase,
  render: () => html`<div class="story-row">
    <ds-button variant="primary"><span slot="icon">${chatIcon}</span>Start chat</ds-button>
    <ds-button><span slot="icon">${chatIcon}</span>Messages</ds-button>
  </div>`,
};
