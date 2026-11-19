/**
 * The AT-13 contract specimen: one description of every Button, Input and Card
 * case, rendered by both runtimes on the Parity page and enumerated by the
 * parity e2e matrix. Variants and sizes come from the component contract, so a
 * new variant shows up here (and in the matrix) without edits.
 */
import { componentContract } from '@ds/conformance/contract';
import type { ButtonSize, ButtonVariant } from '@ds/react';

export type Runtime = 'react' | 'lit';
export type Direction = 'ltr' | 'rtl';

export const runtimes: readonly { id: Runtime; label: string; packageName: string }[] = [
  { id: 'react', label: 'React', packageName: '@ds/react' },
  { id: 'lit', label: 'Lit', packageName: '@ds/lit' },
];

export const directions: readonly { id: Direction; label: string }[] = [
  { id: 'ltr', label: 'LTR' },
  { id: 'rtl', label: 'RTL' },
];

export interface ButtonSpecimen {
  id: string;
  label: string;
  variant: ButtonVariant;
  size: ButtonSize;
  disabled: boolean;
}

export interface InputSpecimen {
  id: string;
  label: string;
  value?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}

export interface CardSpecimen {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  action: ButtonSpecimen;
  footer: readonly ButtonSpecimen[];
}

const variants = componentContract.Button.variants as readonly ButtonVariant[];
const sizes = componentContract.Button.sizes as readonly ButtonSize[];
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const buttonSpecimens: readonly ButtonSpecimen[] = [
  ...variants.flatMap((variant) =>
    sizes.map((size) => ({
      id: `button-${variant}-${size}`,
      label: `${capitalise(variant)} ${size}`,
      variant,
      size,
      disabled: false,
    })),
  ),
  ...variants.map((variant) => ({
    id: `button-${variant}-disabled`,
    label: `${capitalise(variant)} disabled`,
    variant,
    size: 'medium' as const,
    disabled: true,
  })),
];

export const inputSpecimens: readonly InputSpecimen[] = [
  { id: 'input-hint', label: 'Workspace name', value: 'Northwind', hint: 'Shown to everyone in the workspace.' },
  { id: 'input-required', label: 'Work email', value: 'alex@northwind.example', required: true },
  { id: 'input-error', label: 'Billing email', value: 'alex@', error: 'Enter a complete email address.' },
  { id: 'input-disabled', label: 'Organisation ID', value: 'org_4821', hint: 'Managed by your administrator.', disabled: true },
];

export const cardSpecimen: CardSpecimen = {
  id: 'card',
  title: 'Usage',
  subtitle: 'This billing period',
  body: '7,412 of 10,000 API calls used. The quota resets on the first of the month.',
  action: { id: 'card-action', label: 'Details', variant: 'subtle', size: 'small', disabled: false },
  footer: [
    { id: 'card-cancel', label: 'Cancel', variant: 'secondary', size: 'medium', disabled: false },
    { id: 'card-upgrade', label: 'Upgrade', variant: 'primary', size: 'medium', disabled: false },
  ],
};

/** `data-testid` of a specimen in one runtime, e.g. `parity-lit-button-primary-medium`. */
export const parityTestId = (runtime: Runtime, specimenId: string) => `parity-${runtime}-${specimenId}`;
