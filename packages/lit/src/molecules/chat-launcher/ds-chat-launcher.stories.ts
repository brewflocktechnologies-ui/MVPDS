import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, nothing } from 'lit';
import { withActions } from 'storybook/actions/decorator';
import { adoptStyles, embedDeclarations } from '@ds/engine/embed';
import type { CanonicalTokenMap } from '@ds/tokens';
import { iconNames } from '../../index.ts';
import type {
  AttentionMotion,
  BadgeTone,
  IconName,
  LauncherBadgePlacement,
  LauncherHintTrigger,
  LauncherOpenIcon,
  LauncherRing,
  LauncherShape,
  LauncherSize,
  TooltipElevation,
  TooltipPlacement,
  TooltipShape,
  TooltipSize,
  TooltipTone,
} from '../../index.ts';
import { props } from '../../../.storybook/props.ts';

interface Args {
  open: boolean;
  label: string;
  size: LauncherSize;
  shape: LauncherShape;
  ring: LauncherRing;
  icon: IconName | '';
  /** Story only: an uploaded image, put in the icon slot (Storybook's file control gives blob URLs). */
  image?: string[];
  iconFill: boolean;
  openIcon: LauncherOpenIcon;
  hoverDots: boolean;
  hideOnOpen: boolean;
  unread: number;
  badgePlacement: LauncherBadgePlacement;
  badgeTone: BadgeTone;
  badgePulse: boolean;
  hint: string;
  hintPlacement: TooltipPlacement;
  hintArrow: boolean;
  hintTrigger: LauncherHintTrigger;
  hintTone: TooltipTone;
  hintShape: TooltipShape;
  hintSize: TooltipSize;
  hintOutline: boolean;
  hintElevation: TooltipElevation;
  attention: AttentionMotion;
  /** Story only: preview values for the brand gradient tokens a design system sets (empty: the system's own). */
  gradientMid?: string;
  gradientEnd?: string;
  gradientAngle?: number;
}

/** Story-only gradient token preview, in the Gradient (design system tokens) group. */
const GRADIENT = 'Gradient (design system tokens)';

/**
 * Shows the brand gradient with the Gradient controls' values. A real launcher takes them from the design system
 * (set in the Studio), never from a prop: the story writes them as token values on its stage, through the engine's
 * validated `adoptStyles`, and leaves the system's own value for any control left empty.
 */
function previewGradient({ gradientMid, gradientEnd, gradientAngle }: Args): void {
  const tokens: Partial<CanonicalTokenMap> = {};
  if (gradientMid) tokens['color.brand.background-gradient-mid'] = gradientMid;
  if (gradientEnd) tokens['color.brand.background-gradient-end'] = gradientEnd;
  if (typeof gradientAngle === 'number') tokens['gradient.brand.angle'] = String(gradientAngle);
  let declarations = '';
  try {
    declarations = embedDeclarations(tokens).map(([name, value]) => `${name}: ${value};`).join(' ');
  } catch {
    // A value a CSS declaration cannot hold safely: show the system's own gradient.
  }
  adoptStyles(document, 'story-brand-gradient', `.story-brand-gradient { ${declarations} }`);
}

const meta = {
  title: 'Molecules/Chat launcher',
  component: 'ds-chat-launcher',
  args: { open: false, label: 'Chat with us', unread: 0, hint: '', image: [] },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    icon: {
      control: { type: 'select', labels: { '': 'Built-in chat bubble' } },
      options: ['', ...iconNames],
      description: 'A registry icon. For your own image or SVG, use Upload image (the icon slot).',
    },
    image: {
      name: 'Upload image',
      control: { type: 'file', accept: '.png,.jpg,.jpeg,.webp,.gif,.svg' },
      // No table category: the preview turns off controls in its documentation-only categories (slots, parts).
      description: 'Story only: shows the file as `<img slot="icon">`. Clear it to go back to the icon.',
    },
    shape: { control: 'inline-radio', options: ['circle', 'rounded', 'square'] },
    ring: { control: 'inline-radio', options: ['none', 'always', 'hover'] },
    openIcon: { control: 'inline-radio', options: ['close', 'chevron-down'] },
    badgePlacement: { control: 'inline-radio', options: ['top-end', 'top-start', 'bottom-end', 'bottom-start'] },
    badgeTone: { control: 'inline-radio', options: ['danger', 'brand', 'info', 'success'] },
    hintPlacement: { control: 'inline-radio', options: ['start', 'top', 'end', 'bottom'] },
    hintTrigger: { control: 'inline-radio', options: ['hover', 'always'] },
    hintTone: { control: 'inline-radio', options: ['inverse', 'surface', 'brand'] },
    hintShape: { control: 'inline-radio', options: ['rounded', 'bubble', 'pill'] },
    hintSize: { control: 'inline-radio', options: ['sm', 'md'] },
    hintElevation: { control: 'inline-radio', options: ['none', 'low', 'medium', 'high'] },
    gradientMid: {
      name: 'Middle colour',
      control: 'color',
      description: 'Story only: previews `color.brand.background-gradient-mid`. Empty: the design system value.',
      table: { category: GRADIENT },
    },
    gradientEnd: {
      name: 'End colour',
      control: 'color',
      description: 'Story only: previews `color.brand.background-gradient-end`. Empty: the design system value.',
      table: { category: GRADIENT },
    },
    gradientAngle: {
      name: 'Angle',
      control: { type: 'range', min: 0, max: 360, step: 15 },
      description: 'Story only: previews `gradient.brand.angle` in degrees (180: top to bottom). Empty: the design system value.',
      table: { category: GRADIENT },
    },
  },
  parameters: { actions: { handles: ['ds-open-change'] } },
  decorators: [withActions],
  render: (args) => {
    previewGradient(args);
    return html`<div class="story-tooltip-stage story-launcher-stage story-brand-gradient">
    <ds-chat-launcher ${props(args)}>${args.image?.[0] ? html`<img slot="icon" alt="" src=${args.image[0]} />` : nothing}</ds-chat-launcher>
  </div>`;
  },
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

export const Closed: Story = {};
export const Open: Story = { args: { open: true } };
/** Unread messages while closed; the badge is read as "3 unread". */
export const Unread: Story = { args: { unread: 3 } };
/** A hint on hover and focus, with an arrow. */
export const WithHint: Story = { args: { hint: 'Questions? Chat with us' } };
/** A hint on screen the whole time the launcher is closed, like a greeting; it goes away while open. */
export const HintAlwaysVisible: Story = { args: { hint: 'Hi! Questions? Chat with us', hintTrigger: 'always' } };
/** The chat platform's bubble tooltip: a light speech bubble, always on screen while closed, in the card colours of the design system. */
export const SpeechBubbleHint: Story = {
  args: { hint: 'Chat with us', hintTrigger: 'always', hintTone: 'surface', hintShape: 'bubble', hintSize: 'md', hintOutline: true },
};
/**
 * The brand gradient, previewed with the Gradient controls. In an app the design system sets these tokens (Studio),
 * so every launcher and welcome card of the tenant follows; a system that sets none shows its flat brand fill.
 */
export const BrandGradient: Story = { args: { gradientMid: '', gradientEnd: '', gradientAngle: 135 } };
/** Sizes and shapes: every value comes from the size and radius tokens. */
export const SizesAndShapes: Story = {
  render: () => html`<div class="story-row">
    <ds-chat-launcher size="sm" label="Small circle"></ds-chat-launcher>
    <ds-chat-launcher label="Medium rounded" shape="rounded"></ds-chat-launcher>
    <ds-chat-launcher size="lg" shape="square" ring label="Large square with a ring"></ds-chat-launcher>
  </div>`,
};
/** A registry icon, a chevron while open, and dots while the pointer is over it. */
export const IconAndDots: Story = { args: { icon: 'help-circle', openIcon: 'chevron-down', hoverDots: true } };
/** Your own SVG (or an `<img>`) in the icon slot instead of a registry icon; it paints with `currentColor`. */
export const CustomIcon: Story = {
  render: (args) => html`<div class="story-tooltip-stage">
    <ds-chat-launcher ${props(args)}
      ><svg slot="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 15 9h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z"></path></svg
    ></ds-chat-launcher>
  </div>`,
};
/** An image covering the whole button (a logo or a photo), clipped to its shape. Upload your own in the Upload image control. */
export const ImageFill: Story = {
  args: { iconFill: true },
  render: (args) => html`<div class="story-tooltip-stage">
    <ds-chat-launcher ${props(args)}>
      ${args.image?.[0]
        ? html`<img slot="icon" alt="" src=${args.image[0]} />`
        : html`<svg slot="icon" viewBox="0 0 24 24" aria-hidden="true"
            ><circle cx="12" cy="9" r="4" fill="currentColor"></circle><path fill="currentColor" d="M4 22c0-4.4 3.6-8 8-8s8 3.6 8 8z"></path
          ></svg>`}
    </ds-chat-launcher>
  </div>`,
};
/** The badge at the bottom inline start, in the brand tone, pulsing three times. */
export const BadgeOptions: Story = { args: { unread: 5, badgePlacement: 'bottom-start', badgeTone: 'brand', badgePulse: true } };
