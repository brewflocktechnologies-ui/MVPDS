import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

interface Args {
  open: boolean;
  unread: number;
}

const meta = {
  title: 'Organisms/Chatbar',
  component: 'ds-chatbar',
  args: { open: false, unread: 0 },
  parameters: { actions: { handles: ['ds-open-change'] } },
  decorators: [withActions],
  render: ({ open, unread }) =>
    html`<div class="story-tooltip-stage"><ds-chatbar ?open=${open} unread=${unread}>Questions? Chat with us</ds-chatbar></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Bar: Story = {};
export const BarWithUnread: Story = { args: { unread: 2 } };

export const Card: Story = {
  render: ({ open, unread }) => html`<div class="story-tooltip-stage">
    <ds-chatbar layout="card" ?open=${open} unread=${unread}
      >Questions about your plan?<span slot="text">Our team usually replies in a few minutes.</span></ds-chatbar
    >
  </div>`,
};
