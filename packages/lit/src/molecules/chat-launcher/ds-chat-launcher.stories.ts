import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';

interface Args {
  open: boolean;
  label: string;
  unread: number;
  hint: string;
}

const meta = {
  title: 'Molecules/Chat launcher',
  component: 'ds-chat-launcher',
  args: { open: false, label: 'Chat with us', unread: 0, hint: '' },
  parameters: { actions: { handles: ['ds-open-change'] } },
  decorators: [withActions],
  render: (args) => html`<div class="story-tooltip-stage"><ds-chat-launcher ${props(args)}></ds-chat-launcher></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Closed: Story = {};
export const Open: Story = { args: { open: true } };
/** Unread messages while closed; the badge is read as "3 unread". */
export const Unread: Story = { args: { unread: 3 } };
/** A hint on hover and focus. A design system with `color.brand.background-gradient-end` shows a gradient. */
export const WithHint: Story = { args: { hint: 'Questions? Chat with us' } };
