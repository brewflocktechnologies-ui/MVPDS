import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import type { ChatState } from './ds-chat-status.ts';

interface Args {
  state: ChatState;
  position: number;
}

const meta = {
  title: 'Organisms/Chat status',
  component: 'ds-chat-status',
  args: { state: 'queued', position: 3 },
  argTypes: { state: { control: 'inline-radio', options: ['connecting', 'queued', 'sent', 'closed'] } },
  parameters: { actions: { handles: ['ds-start-new'] } },
  decorators: [withActions],
  render: ({ state, position }) => html`<div class="story-panel"><ds-chat-status state=${state} position=${position}></ds-chat-status></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Queued: Story = {};
export const Connecting: Story = { args: { state: 'connecting' } };
export const Sent: Story = { args: { state: 'sent' } };
export const Closed: Story = { args: { state: 'closed' } };
