import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';

interface Args {
  name: string;
  src: string;
  decorative: boolean;
}

const meta = {
  title: 'Primitives/Avatar',
  component: 'ds-avatar',
  args: { name: 'Ada Lovelace', src: '', decorative: false },
  render: ({ name, src, decorative }) => html`<ds-avatar name=${name} src=${src} ?decorative=${decorative}></ds-avatar>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Initials: Story = {};

export const Names: Story = {
  render: () => html`<div class="story-row">
    ${['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Support'].map((name) => html`<ds-avatar name=${name}></ds-avatar>`)}
  </div>`,
};
