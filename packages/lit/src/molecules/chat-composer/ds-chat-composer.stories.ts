import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

interface Args {
  label: string;
  sendLabel: string;
  placeholder: string;
  disabled: boolean;
}

const meta = {
  title: 'Molecules/Chat composer',
  component: 'ds-chat-composer',
  args: { label: 'Message', sendLabel: 'Send', placeholder: 'Write a message…', disabled: false },
  parameters: { actions: { handles: ['ds-send'] } },
  decorators: [withActions],
  render: ({ label, sendLabel, placeholder, disabled }) =>
    html`<div class="story-stack">
      <ds-chat-composer label=${label} send-label=${sendLabel} placeholder=${placeholder} ?disabled=${disabled}></ds-chat-composer>
    </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
