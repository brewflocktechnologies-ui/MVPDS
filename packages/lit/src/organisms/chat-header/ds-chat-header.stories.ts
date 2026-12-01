import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import type { Presence } from '../../atoms/status-dot/ds-status-dot.ts';

interface Args {
  heading: string;
  status: string;
  closeLabel: string;
  presence: Presence | '';
  expandable: boolean;
  expanded: boolean;
}

const meta = {
  title: 'Organisms/Chat header',
  component: 'ds-chat-header',
  args: { heading: 'Support', status: 'Typically replies in a few minutes', closeLabel: 'Close chat', presence: '', expandable: false, expanded: false },
  argTypes: { presence: { control: 'inline-radio', options: ['', 'online', 'away', 'busy', 'offline'] } },
  parameters: { actions: { handles: ['ds-close', 'ds-expand-toggle'] } },
  decorators: [withActions],
  render: ({ heading, status, closeLabel, presence, expandable, expanded }) =>
    html`<div class="story-stack">
      <ds-chat-header
        heading=${heading}
        status=${status}
        close-label=${closeLabel}
        presence=${presence}
        ?expandable=${expandable}
        ?expanded=${expanded}
      ></ds-chat-header>
    </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
export const WithoutStatus: Story = { args: { status: '' } };

/** Presence, the expand button and app-chosen actions (call, video, end chat, more). */
export const WithActions: Story = {
  render: () => html`<div class="story-stack">
    <ds-chat-header heading="Sarah from Acme" status="Online" presence="online" expandable>
      <ds-icon-button slot="actions" variant="subtle" label="Voice call"><ds-icon name="phone"></ds-icon></ds-icon-button>
      <ds-icon-button slot="actions" variant="subtle" label="Video call"><ds-icon name="video"></ds-icon></ds-icon-button>
      <ds-icon-button slot="actions" variant="subtle" label="More options"><ds-icon name="more-horizontal"></ds-icon></ds-icon-button>
    </ds-chat-header>
  </div>`,
};
