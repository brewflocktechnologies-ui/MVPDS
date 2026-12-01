import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import type { Presence } from './ds-status-dot.ts';

interface Args {
  status: Presence;
  ring: boolean;
  pulse: boolean;
  label: string;
}

const meta = {
  title: 'Atoms/Status dot',
  component: 'ds-status-dot',
  args: { status: 'online', ring: false, pulse: false, label: 'Online' },
  argTypes: { status: { control: 'inline-radio', options: ['online', 'away', 'busy', 'offline'] } },
  render: ({ status, ring, pulse, label }) =>
    html`<ds-status-dot status=${status} ?ring=${ring} ?pulse=${pulse} label=${label}></ds-status-dot>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

export const Statuses: Story = {
  render: () => html`<div class="story-row">
    <ds-status-dot status="online" label="Online"></ds-status-dot> Online
    <ds-status-dot status="away" label="Away"></ds-status-dot> Away
    <ds-status-dot status="busy" label="Busy"></ds-status-dot> Busy
    <ds-status-dot status="offline" label="Offline"></ds-status-dot> Offline
  </div>`,
};
