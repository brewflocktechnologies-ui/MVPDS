import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';

interface Args {
  label: string;
  sendLabel: string;
  placeholder: string;
  disabled: boolean;
  busy: boolean;
  attachments: boolean;
  emoji: boolean;
}

const meta = {
  title: 'Molecules/Chat composer',
  component: 'ds-chat-composer',
  args: { label: 'Message', sendLabel: 'Send', placeholder: 'Write a message…', disabled: false, busy: false, attachments: false, emoji: false },
  parameters: { actions: { handles: ['ds-send', 'ds-draft-change', 'ds-attach', 'ds-emoji-toggle'] } },
  decorators: [withActions],
  render: (args) => html`<div class="story-stack"><ds-chat-composer ${props(args)}></ds-chat-composer></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
export const WithTools: Story = { args: { attachments: true, emoji: true } };
/** An upload in progress: typing works, sending waits. */
export const Busy: Story = { args: { attachments: true, busy: true } };
export const Disabled: Story = { args: { disabled: true } };
