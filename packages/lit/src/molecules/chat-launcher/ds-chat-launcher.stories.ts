import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

interface Args {
  open: boolean;
  label: string;
}

const meta = {
  title: 'Molecules/Chat launcher',
  component: 'ds-chat-launcher',
  args: { open: false, label: 'Chat with us' },
  parameters: { actions: { handles: ['ds-open-change'] } },
  decorators: [withActions],
  render: ({ open, label }) => html`<ds-chat-launcher ?open=${open} label=${label}></ds-chat-launcher>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Closed: Story = {};
export const Open: Story = { args: { open: true } };
