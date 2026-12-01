import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import type { MessageSender } from './ds-message-bubble.ts';

interface Args {
  sender: MessageSender;
  author: string;
  time: string;
  text: string;
}

const meta = {
  title: 'Molecules/Message bubble',
  component: 'ds-message-bubble',
  args: { sender: 'other', author: 'Support', time: '09:41', text: 'Hi! How can we help today?' },
  argTypes: { sender: { control: 'inline-radio', options: ['own', 'other'] } },
  render: ({ sender, author, time, text }) =>
    html`<div class="story-stack"><ds-message-bubble sender=${sender} author=${author} time=${time}>${text}</ds-message-bubble></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Other: Story = {};
export const Own: Story = { args: { sender: 'own', author: 'You', text: 'Where can I change my plan?' } };
