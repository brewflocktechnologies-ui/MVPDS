import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import type { TooltipElevation, TooltipPlacement, TooltipShape, TooltipSize, TooltipTone, TooltipTrigger } from './ds-tooltip.ts';
import { props, showcase } from '../../../.storybook/props.ts';

interface Args {
  text: string;
  placement: TooltipPlacement;
  trigger: TooltipTrigger;
  open: boolean;
  arrow: boolean;
  tone: TooltipTone;
  shape: TooltipShape;
  size: TooltipSize;
  outline: boolean;
  elevation: TooltipElevation;
}

const meta = {
  title: 'Atoms/Tooltip',
  component: 'ds-tooltip',
  args: { text: 'Chat with us', placement: 'top', trigger: 'hover', open: false },
  argTypes: {
    placement: { control: 'inline-radio', options: ['top', 'bottom', 'start', 'end'] },
    trigger: { control: 'inline-radio', options: ['hover', 'manual'] },
    tone: { control: 'inline-radio', options: ['inverse', 'surface', 'brand'] },
    shape: { control: 'inline-radio', options: ['rounded', 'bubble', 'pill'] },
    size: { control: 'inline-radio', options: ['sm', 'md'] },
    elevation: { control: 'inline-radio', options: ['none', 'low', 'medium', 'high'] },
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

/** Every look comes from tokens: three tones, three shapes (the speech bubble's small corner faces the element), two sizes, an outline. */
export const Looks: Story = {
  parameters: showcase,
  render: () => html`<div class="story-tooltip-stage story-row">
    <ds-tooltip text="Inverse" placement="start" trigger="manual" open arrow><ds-button>inverse</ds-button></ds-tooltip>
    <ds-tooltip text="Surface, bubble" placement="start" trigger="manual" open arrow tone="surface" shape="bubble" size="md"
      ><ds-button>surface</ds-button></ds-tooltip
    >
    <ds-tooltip text="Outlined" placement="start" trigger="manual" open arrow tone="surface" outline elevation="none"
      ><ds-button>outline</ds-button></ds-tooltip
    >
    <ds-tooltip text="Brand pill" placement="start" trigger="manual" open arrow tone="brand" shape="pill" elevation="high"
      ><ds-button>brand</ds-button></ds-tooltip
    >
  </div>`,
};
