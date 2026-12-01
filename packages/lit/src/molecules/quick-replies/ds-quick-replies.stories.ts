import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';

interface Args {
  label: string;
  replies: string[];
}

const meta = {
  title: 'Molecules/Quick replies',
  component: 'ds-quick-replies',
  args: { label: 'Suggested replies', replies: ['Billing', 'Change my plan', 'Talk to a person'] },
  parameters: { actions: { handles: ['ds-quick-reply'] } },
  decorators: [withActions],
  render: ({ label, replies }) => html`<ds-quick-replies label=${label} .replies=${replies}></ds-quick-replies>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
