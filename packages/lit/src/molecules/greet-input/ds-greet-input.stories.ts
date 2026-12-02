import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import type { GreetInputLayout } from './ds-greet-input.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  layout: GreetInputLayout;
  placeholder: string;
}

const meta = {
  title: 'Molecules/Greet input',
  component: 'ds-greet-input',
  args: { layout: 'joined', placeholder: 'Write your message…' },
  argTypes: { layout: { control: 'inline-radio', options: ['joined', 'separated'] } },
  parameters: { actions: { handles: ['ds-greet-submit'] } },
  decorators: [withActions],
  render: (args) => html`<div class="story-stack"><ds-greet-input ${props(args)}></ds-greet-input></div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Joined: Story = {};
export const Separated: Story = { args: { layout: 'separated' } };
