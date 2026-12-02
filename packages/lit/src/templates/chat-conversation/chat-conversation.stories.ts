import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

/** The chat components assembled as the embed's conversation panel lays them out. */
const meta = {
  title: 'Templates/Chat conversation',
  tags: ['!autodocs'],
  // A fixed composition: no Controls panel (each component's own story has its controls).
  parameters: { controls: { disable: true }, actions: { handles: ['ds-send', 'ds-close', 'ds-quick-reply', 'ds-open-change'] } },
  decorators: [withActions],
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Panel: Story = {
  render: () => html`<div class="story-stack">
    <div class="story-panel">
      <ds-chat-header heading="Support" status="Typically replies in a few minutes"></ds-chat-header>
      <ds-message-list>
        <ds-message-bubble author="Support" time="09:41">Hi! How can we help today?</ds-message-bubble>
        <ds-message-bubble sender="own" author="You" time="09:42">Where can I change my plan?</ds-message-bubble>
        <ds-typing-indicator label="Support is typing"></ds-typing-indicator>
      </ds-message-list>
      <ds-quick-replies .replies=${['Billing', 'Change my plan', 'Talk to a person']}></ds-quick-replies>
      <ds-chat-composer placeholder="Write a message…"></ds-chat-composer>
    </div>
    <div class="story-row"><ds-chat-launcher open label="Chat with us"></ds-chat-launcher></div>
  </div>`,
};
