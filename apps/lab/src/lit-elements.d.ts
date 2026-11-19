/**
 * JSX typings for the `@ds/lit` tags the lab renders. React 19 passes a prop
 * to a custom element as a property when the element has it (after upgrade)
 * and as an attribute otherwise, so each tag accepts the global HTML attributes
 * plus the element's own public properties.
 */
import type { HTMLAttributes, RefAttributes } from 'react';
import type { DsButton, DsCard, DsInput } from '@ds/lit';

type ElementProps<E extends HTMLElement, P extends keyof E> = HTMLAttributes<E> & RefAttributes<E> & Partial<Pick<E, P>>;

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'ds-button': ElementProps<DsButton, 'variant' | 'size' | 'disabled' | 'fullWidth' | 'type'>;
      'ds-input': ElementProps<DsInput, 'label' | 'hint' | 'error' | 'required' | 'disabled' | 'value' | 'name' | 'type'>;
      'ds-card': ElementProps<DsCard, 'heading' | 'subheading' | 'padding'>;
    }
  }
}
