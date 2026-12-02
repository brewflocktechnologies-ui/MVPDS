import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';

interface Args {
  open: boolean;
  heading: string;
  text: string;
  input: boolean;
}

const meta = {
  title: 'Organisms/Greet window',
  component: 'ds-greet-window',
  args: { open: true, heading: 'Need help with your order?', text: 'We are online and happy to help.', input: false },
  parameters: { actions: { handles: ['ds-open', 'ds-dismiss', 'ds-greet-submit'] } },
  decorators: [withActions],
  render: (args) => html`<ds-greet-window ${props(args)}></ds-greet-window>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
/** A first-message field, so visitors can start typing straight away. */
export const WithInput: Story = { args: { input: true } };
