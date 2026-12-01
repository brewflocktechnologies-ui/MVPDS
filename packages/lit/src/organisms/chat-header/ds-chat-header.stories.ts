import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

interface Args {
  heading: string;
  status: string;
  closeLabel: string;
}

const meta = {
  title: 'Organisms/Chat header',
  component: 'ds-chat-header',
  args: { heading: 'Support', status: 'Typically replies in a few minutes', closeLabel: 'Close chat' },
  parameters: { actions: { handles: ['ds-close'] } },
  decorators: [withActions],
  render: ({ heading, status, closeLabel }) =>
    html`<div class="story-stack"><ds-chat-header heading=${heading} status=${status} close-label=${closeLabel}></ds-chat-header></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
export const WithoutStatus: Story = { args: { status: '' } };
