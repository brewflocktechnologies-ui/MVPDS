/**
 * `import '@ds/lit/define'`: registers every public tag in the global registry
 * (apps, Storybook, the embed panel's own document). Tags someone else already
 * defined are left alone. The scoped-registry polyfill loads first when the
 * browser needs it, since composite components scope their internals; await
 * `defined` before relying on upgraded elements.
 */
import { ensureScopedRegistries } from './base/polyfill';
import { elements } from './elements';

export const defined: Promise<void> = ensureScopedRegistries().then(() => {
  for (const [tag, element] of Object.entries(elements)) {
    if (!customElements.get(tag)) customElements.define(tag, element);
  }
});
