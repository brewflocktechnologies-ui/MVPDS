import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { props, showcase } from '../../../.storybook/props.ts';

interface Args {
  label: string;
  value: string;
  disabled: boolean;
}

const meta = {
  title: 'Atoms/Menu item',
  component: 'ds-menu-item',
  args: { label: 'Download transcript', value: 'download', disabled: false },
  parameters: { actions: { handles: ['ds-select'] } },
  // `label` is the slot text; `value` and `disabled` are properties of ds-menu-item.
  render: (args) => html`<div class="story-menu" role="menu" aria-label="Chat options">
    <ds-menu-item ${props(args)}><ds-icon slot="icon" name="download"></ds-icon>${args.label}</ds-menu-item>
  </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

/** The items of the chat widget's two menus. Keyboard navigation between items comes with `ds-menu` (a molecule). */
export const ChatMenus: Story = {
  parameters: showcase,
  render: () => html`<div class="story-row">
    <div class="story-menu" role="menu" aria-label="Attach">
      <ds-menu-item value="image"><ds-icon slot="icon" name="image"></ds-icon>Send an image</ds-menu-item>
      <ds-menu-item value="screenshot"><ds-icon slot="icon" name="camera"></ds-icon>Add screenshot</ds-menu-item>
    </div>
    <div class="story-menu" role="menu" aria-label="Chat options">
      <ds-menu-item value="transcript"><ds-icon slot="icon" name="download"></ds-icon>Download transcript</ds-menu-item>
      <ds-menu-item value="sounds"><ds-icon slot="icon" name="volume"></ds-icon>Sounds<span slot="end">On</span></ds-menu-item>
      <ds-menu-item value="end" disabled><ds-icon slot="icon" name="power"></ds-icon>End chat</ds-menu-item>
    </div>
  </div>`,
};
