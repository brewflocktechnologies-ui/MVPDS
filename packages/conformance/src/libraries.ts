/**
 * Component library registry.
 *
 * Every runtime that ships Button / Input / Card registers here, plus any
 * contract component scoped to it (`libraries` in contract.ts). The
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

/**
 * A library styled with Tailwind utilities. Its component `styles` are the
 * sources holding the class names; the contract test compiles those classes
 * against `stylesheet` and checks the generated utilities.
 */
export interface TailwindStyling {
  /** Tailwind entry stylesheet (`@import "tailwindcss"` + token theme), relative to `root`. */
  stylesheet: string;
  /** shadcn compatibility bridge (shadcn variable → canonical token), relative to `root`. */
  bridge?: string;
}

export interface ComponentLibrary {
  /** Short id used in test names. */
  id: string;
  /** Workspace package name. */
  packageName: string;
  /** Source root, repo-relative. Every hygiene scan runs over this directory. */
  root: string;
  /** Present when components are styled with Tailwind utilities instead of CSS files. */
  tailwind?: TailwindStyling;
  /** Exactly the contract components the library implements (`contractNamesFor(id)`). */
  components: Partial<Record<ContractComponentName, ComponentEntry>>;
}

export const componentLibraries: ComponentLibrary[] = [
  {
    id: 'react',
    packageName: '@ds/react',
    root: 'packages/react/src',
    tailwind: { stylesheet: 'styles.css', bridge: 'bridge.css' },
    components: {
      Button: { source: 'components/ui/button.tsx', styles: ['components/ui/button.tsx'] },
      Input: { source: 'components/ui/input.tsx', styles: ['components/ui/input.tsx'] },
      Card: { source: 'components/ui/card.tsx', styles: ['components/ui/card.tsx'] },
    },
  },
  {
    id: 'lit',
    packageName: '@ds/lit',
    root: 'packages/lit/src',
    components: {
      Button: { source: 'atoms/button/ds-button.ts', exportName: 'DsButton', styles: ['atoms/button/button.styles.ts'] },
      Input: { source: 'atoms/input/ds-input.ts', exportName: 'DsInput', styles: ['atoms/field/field.styles.ts'] },
      Card: { source: 'atoms/card/ds-card.ts', exportName: 'DsCard', styles: ['atoms/card/ds-card.ts'] },
      ChatLauncher: {
        source: 'molecules/chat-launcher/ds-chat-launcher.ts',
        exportName: 'DsChatLauncher',
        styles: ['molecules/chat-launcher/ds-chat-launcher.ts', 'base/brand-gradient.ts', 'base/attention.ts'],
      },
    },
  },
];
