import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import type { HeroAvatar } from '../../molecules/welcome-hero/ds-welcome-hero.ts';

interface Args {
  heading: string;
  description: string;
  replyTime: string;
  startLabel: string;
}

const team: HeroAvatar[] = [{ name: 'Ada Lovelace' }, { name: 'Grace Hopper' }, { name: 'Alan Turing' }];

const meta = {
  title: 'Organisms/Welcome card',
  component: 'ds-welcome-card',
  args: {
    heading: 'Hi there 👋',
    description: 'Ask us anything, or share your feedback.',
    replyTime: 'Typically replies in 5 minutes',
    startLabel: 'Send us a message',
  },
  parameters: { actions: { handles: ['ds-start', 'ds-close'] } },
  decorators: [withActions],
  render: ({ heading, description, replyTime, startLabel }) => html`<div class="story-panel">
    <ds-welcome-card
      heading=${heading}
      description=${description}
      reply-time=${replyTime}
      start-label=${startLabel}
      avatars-label="Our support team"
      .avatars=${team}
      ><span slot="footer">Powered by Acme</span></ds-welcome-card
    >
  </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

/** A design system that sets `color.brand.background-gradient-end` turns the background into a gradient. */
export const Default: Story = {};
