import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';
import type { GreetDismissPlacement, GreetInputPlacement, GreetMediaAlign, GreetMediaSize, GreetTextAlign } from '../../index.ts';

interface Args {
  open: boolean;
  heading: string;
  text: string;
  input: boolean;
  inputPlacement?: GreetInputPlacement;
  inputDelay?: number;
  mediaAlign?: GreetMediaAlign;
  mediaSize?: GreetMediaSize;
  textAlign?: GreetTextAlign;
  dismissPlacement?: GreetDismissPlacement;
}

const meta = {
  title: 'Organisms/Greet window',
  component: 'ds-greet-window',
  args: { open: true, heading: 'Need help with your order?', text: 'We are online and happy to help.', input: false },
  argTypes: {
    mediaAlign: { control: 'inline-radio', options: ['start', 'center', 'end'] },
    mediaSize: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    textAlign: { control: 'inline-radio', options: ['start', 'center', 'end'] },
    inputPlacement: { control: 'inline-radio', options: ['inside', 'below'] },
    dismissPlacement: { control: 'inline-radio', options: ['inside', 'outside'] },
  },
  parameters: { actions: { handles: ['ds-open', 'ds-dismiss', 'ds-greet-submit', 'ds-draft-change'] } },
  decorators: [withActions],
  render: (args) => html`<ds-greet-window ${props(args)}></ds-greet-window>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
/** A first-message field, so visitors can start typing straight away. */
export const WithInput: Story = { args: { input: true } };
/**
 * The chat platform's greeting: centred, a larger icon, the close button above the card and the field
 * as its own pill below it, appearing two seconds after the greeting.
 */
export const ChatPlatformLook: Story = {
  args: {
    input: true,
    inputPlacement: 'below',
    inputDelay: 2,
    mediaAlign: 'center',
    mediaSize: 'lg',
    textAlign: 'center',
    dismissPlacement: 'outside',
  },
};
