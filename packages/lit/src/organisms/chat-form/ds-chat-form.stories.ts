import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import type { ChatFormSchema } from './ds-chat-form.ts';

const prechat: ChatFormSchema = {
  id: 'prechat',
  title: 'Before we start',
  subtitle: 'Tell us a little about you so we can help faster.',
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Ada Lovelace' },
    { name: 'email', label: 'Email', type: 'email', required: true, placeholder: 'ada@example.com' },
    { name: 'topic', label: 'Topic', type: 'select', placeholder: 'Choose a topic', options: ['Billing', 'Sales', 'Technical support'] },
  ],
};

const offline: ChatFormSchema = {
  id: 'offline',
  title: 'We are offline',
  subtitle: 'Leave a message and we will reply by email.',
  submitLabel: 'Send message',
  fields: [
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'message', label: 'Message', type: 'textarea', required: true, rows: 4 },
  ],
};

const postchat: ChatFormSchema = {
  id: 'postchat',
  title: 'How did we do?',
  submitLabel: 'Send feedback',
  fields: [
    { name: 'rating', label: 'Rating', type: 'select', required: true, options: ['Great', 'Good', 'Okay', 'Poor'] },
    { name: 'comment', label: 'Anything else?', type: 'textarea', hint: 'Optional' },
  ],
};

interface Args {
  submitting: boolean;
  disabled: boolean;
}

const meta = {
  title: 'Organisms/Chat form',
  component: 'ds-chat-form',
  args: { submitting: false, disabled: false },
  parameters: { actions: { handles: ['ds-form-submit', 'ds-field-change'] } },
  decorators: [withActions],
  render: ({ submitting, disabled }) =>
    html`<div class="story-panel"><ds-chat-form .schema=${prechat} ?submitting=${submitting} ?disabled=${disabled}></ds-chat-form></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

/** Submit it empty to see the errors; the first invalid field gets focus. */
export const PreChat: Story = {};
export const Offline: Story = { render: () => html`<div class="story-panel"><ds-chat-form .schema=${offline}></ds-chat-form></div>` };
export const PostChat: Story = { render: () => html`<div class="story-panel"><ds-chat-form .schema=${postchat}></ds-chat-form></div>` };
export const Submitting: Story = { args: { submitting: true } };
