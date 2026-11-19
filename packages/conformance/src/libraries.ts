/**
 * Component library registry.
 *
 * Every runtime that ships Button / Input / Card registers here. The
 * architecture and contract tests iterate this list, so adding `@ds/react` or
 * `@ds/lit` later means adding one entry, not new tests.
 *
 * Paths are repo-relative (forward slashes). Component paths are relative to
 * the library `root`.
 */
import type { ContractComponentName } from './contract';

export interface ComponentEntry {
  /** The one source file that defines the component. */
  source: string;
  /** Identifier the source defines, when it differs from the contract name (e.g. Lit `class DsButton`). */
  exportName?: string;
  /**
   * Files holding the component's styles. For CSS-file libraries these are
   * `.css` files the source must import; for libraries that keep styles in
   * the source (e.g. Lit `css` templates) list the source file itself.
   */
  styles: string[];
}

export interface ComponentLibrary {
  /** Short id used in test names. */
  id: string;
  /** Workspace package name. */
  packageName: string;
  /** Source root, repo-relative. Every hygiene scan runs over this directory. */
  root: string;
  components: Record<ContractComponentName, ComponentEntry>;
}

export const componentLibraries: ComponentLibrary[] = [
  {
    id: 'react',
    packageName: '@ds/components',
    root: 'packages/components/src',
    components: {
      Button: { source: 'Button/Button.tsx', styles: ['Button/Button.css'] },
      Input: { source: 'Input/Input.tsx', styles: ['Input/Input.css'] },
      Card: { source: 'Card/Card.tsx', styles: ['Card/Card.css'] },
    },
  },
  {
    id: 'lit',
    packageName: '@ds/lit',
    root: 'packages/lit/src',
    components: {
      Button: { source: 'button/ds-button.ts', exportName: 'DsButton', styles: ['button/button.styles.ts'] },
      Input: { source: 'input/ds-input.ts', exportName: 'DsInput', styles: ['field/field.styles.ts'] },
      Card: { source: 'card/ds-card.ts', exportName: 'DsCard', styles: ['card/ds-card.ts'] },
    },
  },
];
