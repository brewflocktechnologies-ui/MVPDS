import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { props } from '../../../.storybook/props.ts';

interface Args {
  dismissible: boolean;
}

const meta = {
  title: 'Molecules/Consent banner',
  component: 'ds-consent-banner',
  args: { dismissible: true },
  parameters: { actions: { handles: ['ds-dismiss'] } },
  decorators: [withActions],
  render: (args) => html`<div class="story-stack">
    <ds-consent-banner ${props(args)}
      >By chatting you agree to our <a href="#">terms</a> and <a href="#">privacy policy</a>.</ds-consent-banner
    >
  </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
export const NotDismissible: Story = { args: { dismissible: false } };
