/**
 * Component contract: the public shape of Button, Input and Card that every
 * registered component library must implement, and the canonical tokens each
 * part consumes. Derived from the original `@ds/components` CSS (the first
 * reference implementation, now `@ds/react`). A component that only some
 * libraries ship (the chat launcher, Lit only) names them in `libraries`.
 *
 * Tests check that every listed token exists in the canonical list, that each
 * implementing library's styles for the component reference every listed token,
 * and, where `api` is given, that the source declares exactly that public API.
 */
import type { CanonicalTokenName } from '@ds/tokens/canonical';

export type ContractComponentName = 'Button' | 'Input' | 'Card' | 'ChatLauncher';

/** The public API a component's source declares (Lit: `@property` attributes and the `@slot`, `@csspart`, `@fires` doc tags). */
export interface ContractApi {
  attributes: readonly string[];
  slots: readonly string[];
  parts: readonly string[];
  events: readonly string[];
}

export interface ComponentContract {
  /** Ids of the libraries that implement it (`libraries.ts`); every library when absent. */
  libraries?: readonly string[];
  /** Exact public API, checked against the source. */
  api?: ContractApi;
  /** Visual variants (`variant` prop). */
  variants: readonly string[];
  /** Control sizes (`size` prop). Empty when the component has one size. */
  sizes: readonly string[];
  /** Interaction / validation states that have their own styling. */
  states: readonly string[];
  /** Other enumerated props that change styling (e.g. Card `padding`). */
  options?: Readonly<Record<string, readonly string[]>>;
  /** Canonical tokens consumed per part (root first). */
  parts: Readonly<Record<string, readonly CanonicalTokenName[]>>;
}

export const componentContract: Record<ContractComponentName, ComponentContract> = {
  Button: {
    variants: ['primary', 'secondary', 'subtle'],
    sizes: ['small', 'medium'],
    states: ['rest', 'hover', 'pressed', 'focus-visible', 'disabled'],
    options: { fullWidth: ['false', 'true'], iconOnly: ['false', 'true'] },
    parts: {
      root: [
        'size.control-height',
        'spacing.control-padding-x',
        'spacing.s',
        'spacing.xs',
        'stroke.width.thin',
        'radius.control',
        'font.family.base',
        'font.size.300',
        'font.size.200',
        'font.weight.semibold',
        'line-height.300',
        'line-height.200',
        // primary
        'color.brand.background',
        'color.brand.background-hover',
        'color.brand.background-pressed',
        'color.foreground.on-brand',
        // secondary
        'color.background.1',
        'color.background.1-hover',
        'color.background.1-pressed',
        'color.stroke.1',
        'color.foreground.1',
        // subtle
        'color.brand.foreground',
        'color.background.subtle-hover',
        // focus
        'focus.width',
        'color.focus.stroke-outer',
        'color.focus.stroke-inner',
        // disabled
        'color.background.disabled',
        'color.stroke.disabled',
        'color.foreground.disabled',
      ],
      icon: ['font.size.400'],
      label: [],
    },
  },
  Input: {
    variants: [],
    sizes: [],
    states: ['rest', 'hover', 'focus', 'invalid', 'disabled'],
    options: { required: ['false', 'true'] },
    parts: {
      field: ['spacing.xs', 'font.family.base'],
      label: [
        'color.foreground.1',
        'color.foreground.disabled',
        'font.size.300',
        'font.weight.semibold',
        'line-height.300',
      ],
      required: ['color.status.danger.foreground'],
      control: [
        'size.input-height',
        'spacing.control-padding-x',
        'color.background.1',
        'color.foreground.1',
        'color.foreground.3',
        'stroke.width.thin',
        'stroke.width.thick',
        'color.stroke.1',
        'color.stroke.accessible',
        'color.brand.stroke',
        'radius.input',
        'font.size.300',
        'font.weight.regular',
        'line-height.300',
        'color.status.danger.border',
        'color.background.disabled',
        'color.stroke.disabled',
        'color.foreground.disabled',
      ],
      hint: ['font.size.200', 'line-height.200', 'color.foreground.3', 'color.foreground.disabled'],
      error: ['font.size.200', 'line-height.200', 'color.status.danger.foreground'],
    },
  },
  Card: {
    variants: [],
    sizes: [],
    states: ['rest'],
    options: { padding: ['normal', 'none'] },
    parts: {
      root: [
        'color.surface.card',
        'color.foreground.1',
        'stroke.width.thin',
        'color.stroke.2',
        'radius.surface',
        'shadow.card',
        'font.family.base',
        'font.size.300',
        'line-height.300',
      ],
      header: ['spacing.m', 'spacing.l'],
      heading: ['spacing.xxs'],
      title: ['color.foreground.1', 'font.size.400', 'font.weight.semibold', 'line-height.400'],
      subtitle: ['color.foreground.2', 'font.size.200', 'line-height.200'],
      actions: ['spacing.s'],
      body: ['spacing.l'],
      footer: [
        'spacing.s',
        'spacing.m',
        'spacing.l',
        'stroke.width.thin',
        'color.stroke.2',
        'color.background.2',
      ],
    },
  },
  ChatLauncher: {
    libraries: ['lit'],
    variants: [],
    sizes: ['sm', 'md', 'lg'],
    states: ['rest', 'hover', 'open', 'focus-visible'],
    options: {
      shape: ['circle', 'rounded', 'square'],
      ring: ['none', 'always', 'hover'],
      badgePlacement: ['top-end', 'top-start', 'bottom-end', 'bottom-start'],
      attention: ['none', 'pulse', 'bounce', 'float', 'wiggle'],
      openIcon: ['close', 'chevron-down'],
    },
    api: {
      attributes: [
        'open',
        'label',
        'size',
        'shape',
        'ring',
        'icon',
        'icon-fill',
        'open-icon',
        'hover-dots',
        'hide-on-open',
        'unread',
        'unread-label',
        'badge-placement',
        'badge-tone',
        'badge-pulse',
        'badge-max',
        'badge-dot',
        'hint',
        'hint-placement',
        'hint-arrow',
        'hint-trigger',
        'hint-tone',
        'hint-shape',
        'hint-size',
        'hint-outline',
        'hint-elevation',
        'attention',
      ],
      slots: ['icon', 'badge'],
      parts: ['badge'],
      events: ['ds-open-change'],
    },
    parts: {
      root: [
        'size.control-height',
        'radius.circular',
        'radius.xlarge',
        'radius.medium',
        'shadow.16',
        // brand gradient
        'color.brand.background',
        'color.brand.background-gradient-mid',
        'color.brand.background-gradient-end',
        'gradient.brand.angle',
        // ring
        'color.brand.ring',
        'color.surface.card',
        'stroke.width.thick',
        'stroke.width.thin',
        // motion
        'motion.duration.normal',
        'motion.duration.fast',
        'motion.duration.attention',
        'motion.duration.loop',
        'motion.easing.standard',
        'motion.easing.emphasized',
        'motion.scale.hover',
        'motion.scale.pulse',
      ],
      icon: ['font.size.500', 'font.size.600', 'font.size.700'],
      badge: ['color.surface.card', 'stroke.width.thick', 'spacing.xxs'],
    },
  },
};

export const contractComponentNames = Object.keys(componentContract) as ContractComponentName[];

/** The contract components a library must implement. */
export function contractNamesFor(libraryId: string): ContractComponentName[] {
  return contractComponentNames.filter((name) => componentContract[name].libraries?.includes(libraryId) ?? true);
}

/** Every canonical token a component's contract lists, de-duplicated. */
export function contractTokens(name: ContractComponentName): CanonicalTokenName[] {
  return [...new Set(Object.values(componentContract[name].parts).flat())];
}
