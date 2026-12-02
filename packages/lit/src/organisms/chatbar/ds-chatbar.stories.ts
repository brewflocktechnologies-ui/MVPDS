import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, nothing } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import type { ChatbarLayout } from './ds-chatbar.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  layout: ChatbarLayout;
  open: boolean;
  unread: number;
  text: string;
  supporting: string;
}

const meta = {
  title: 'Organisms/Chatbar',
  component: 'ds-chatbar',
  args: { layout: 'bar', open: false, unread: 0, text: 'Questions? Chat with us', supporting: '' },
  parameters: { actions: { handles: ['ds-open-change'] } },
  decorators: [withActions],
  // `text` is the bar text or card heading and `supporting` the card's second line (slot content);
  // every other control is a property of ds-chatbar.
  render: (args) => html`<div class="story-tooltip-stage">
    <ds-chatbar ${props(args)}
      >${args.text}${args.supporting ? html`<span slot="text">${args.supporting}</span>` : nothing}</ds-chatbar
    >
  </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Bar: Story = {};
export const BarWithUnread: Story = { args: { unread: 2 } };

export const Card: Story = {
  args: { layout: 'card', text: 'Questions about your plan?', supporting: 'Our team usually replies in a few minutes.' },
};
