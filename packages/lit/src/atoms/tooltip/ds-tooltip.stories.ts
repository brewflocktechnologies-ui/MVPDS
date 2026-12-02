import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import type { TooltipPlacement, TooltipTrigger } from './ds-tooltip.ts';
import { props, showcase } from '../../../.storybook/props.ts';

interface Args {
  text: string;
  placement: TooltipPlacement;
  trigger: TooltipTrigger;
  open: boolean;
}

const meta = {
  title: 'Atoms/Tooltip',
  component: 'ds-tooltip',
  args: { text: 'Chat with us', placement: 'top', trigger: 'hover', open: false },
  argTypes: {
    placement: { control: 'inline-radio', options: ['top', 'bottom', 'start', 'end'] },
    trigger: { control: 'inline-radio', options: ['hover', 'manual'] },
  },
  render: (args) => html`<div class="story-tooltip-stage">
    <ds-tooltip ${props(args)}>
      <ds-button variant="primary">Hover or focus me</ds-button>
    </ds-tooltip>
  </div>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {};

/** `trigger="manual"` with `open`: a greeting that stays next to the launcher until the app closes it. */
export const Placements: Story = {
  parameters: showcase,
  render: () => html`<div class="story-tooltip-stage story-row">
    ${(['top', 'bottom', 'start', 'end'] as const).map(
      (placement) => html`<ds-tooltip text=${placement} placement=${placement} trigger="manual" open>
        <ds-button>${placement}</ds-button>
      </ds-tooltip>`,
    )}
  </div>`,
};
