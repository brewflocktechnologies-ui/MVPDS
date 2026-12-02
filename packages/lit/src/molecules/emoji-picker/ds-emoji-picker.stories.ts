import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';

interface Args {
  open: boolean;
  columns: 6 | 8;
}

const meta = {
  title: 'Molecules/Emoji picker',
  component: 'ds-emoji-picker',
  args: { open: true, columns: 6 },
  argTypes: { columns: { control: 'inline-radio', options: [6, 8] } },
  parameters: { actions: { handles: ['ds-emoji', 'ds-close'] } },
  decorators: [withActions],
  render: (args) => html`<ds-emoji-picker ${props(args)}></ds-emoji-picker>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
