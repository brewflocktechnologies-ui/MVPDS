import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';

const meta = {
  title: 'Molecules/Chat footer',
  component: 'ds-chat-footer',
  render: () => html`<div class="story-stack"><ds-chat-footer>Powered by <a href="#">Acme</a></ds-chat-footer></div>`,
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {};
