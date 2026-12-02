import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';

interface Args {
  open: boolean;
  label: string;
}

const meta = {
  title: 'Molecules/Menu',
  component: 'ds-menu',
  args: { open: true, label: 'Chat options' },
  parameters: { actions: { handles: ['ds-select', 'ds-close'] } },
  decorators: [withActions],
  render: (args) => html`<ds-menu ${props(args)}>
    <ds-menu-item value="transcript"><ds-icon slot="icon" name="download"></ds-icon>Download transcript</ds-menu-item>
    <ds-menu-item value="sounds"><ds-icon slot="icon" name="volume"></ds-icon>Sounds<span slot="end">On</span></ds-menu-item>
    <ds-menu-item value="end"><ds-icon slot="icon" name="power"></ds-icon>End chat</ds-menu-item>
  </ds-menu>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

/** Arrow keys, Home and End move between items; Enter chooses; Escape asks to close. */
export const ChatOptions: Story = {};

export const Attach: Story = {
  args: { label: 'Attach' },
  render: (args) => html`<ds-menu ${props(args)}>
    <ds-menu-item value="image"><ds-icon slot="icon" name="image"></ds-icon>Send an image</ds-menu-item>
    <ds-menu-item value="screenshot"><ds-icon slot="icon" name="camera"></ds-icon>Add screenshot</ds-menu-item>
  </ds-menu>`,
};
