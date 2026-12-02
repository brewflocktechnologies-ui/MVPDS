import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import type { HeroAvatar, WelcomeHeroTone } from './ds-welcome-hero.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  heading: string;
  description: string;
  tone: WelcomeHeroTone;
  avatars: HeroAvatar[];
  avatarsLabel: string;
}

const team: HeroAvatar[] = [{ name: 'Ada Lovelace' }, { name: 'Grace Hopper' }, { name: 'Alan Turing' }];

const meta = {
  title: 'Molecules/Welcome hero',
  component: 'ds-welcome-hero',
  args: {
    heading: 'Hi there 👋',
    description: 'Ask us anything. We usually reply in a few minutes.',
    tone: 'brand',
    avatars: team,
    avatarsLabel: 'Our support team',
  },
  argTypes: { tone: { control: 'inline-radio', options: ['brand', 'surface'] } },
  render: (args) => html`<div class=${args.tone === 'brand' ? 'story-brand-panel' : 'story-stack'}>
    <ds-welcome-hero ${props(args)}></ds-welcome-hero>
  </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

/** On the brand fill, as inside the welcome card. */
export const OnBrand: Story = {};
export const OnSurface: Story = { args: { tone: 'surface' } };
