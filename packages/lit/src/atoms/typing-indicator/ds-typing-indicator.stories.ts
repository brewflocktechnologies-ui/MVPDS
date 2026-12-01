import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';

interface Args {
  label: string;
}

const meta = {
  title: 'Atoms/Typing indicator',
  component: 'ds-typing-indicator',
  args: { label: 'Support is typing' },
  render: ({ label }) => html`<ds-typing-indicator label=${label}></ds-typing-indicator>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
