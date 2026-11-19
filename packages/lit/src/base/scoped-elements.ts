/**
 * ScopedElementsMixin: a component's internal elements are defined in its own
 * CustomElementRegistry, attached to its shadow root, so a host page (or a
 * second embed, or another version) defining the same tag names can't collide.
 *
 *   class DsChatLauncher extends ScopedElementsMixin(DsElement) {
 *     static scopedElements = { 'ds-icon-button': DsIconButton };
 *     render() {
 *       const button = this.scopedTag('ds-icon-button');
 *       return html`<${button} label="Chat"></${button}>`; // html from lit/static-html.js
 *     }
 *   }
 *
 * Native: `attachShadow({ customElementRegistry })`, and Lit clones templates
 * with `document.importNode(…, { customElementRegistry })`.
 * Polyfill (pre-2026 browsers): `attachShadow({ registry })` and
 * `shadowRoot.importNode`. The polyfill delegates to native definitions by tag
 * name, so a tag the page defined before it loaded can't be scoped; internal
 * tags therefore get a unique alias under the polyfill, which `scopedTag`
 * returns. Templates (and CSS) must not hard-code internal tag names.
 */
import type { LitElement } from 'lit';
import { unsafeStatic, type StaticValue } from 'lit/static-html.js';
import { isScopedRegistryPolyfilled } from './scoped-registry';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- mixin constructors must accept any arguments
type LitConstructor = abstract new (...args: any[]) => LitElement;

/** The polyfill adds `importNode` to shadow roots, creating nodes in the root's registry. */
interface PolyfilledShadowRoot extends ShadowRoot {
  importNode(node: Node, deep?: boolean): Node;
}

interface Scope {
  registry: CustomElementRegistry;
  tags: Map<string, StaticValue>;
  polyfilled: boolean;
}

/** One registry per component class, shared by all of its shadow roots. */
const scopes = new WeakMap<object, Scope>();
let aliases = 0;

function scopeOf(ctor: { scopedElements: Readonly<Record<string, CustomElementConstructor>> }): Scope {
  let scope = scopes.get(ctor);
  if (!scope) {
    const polyfilled = isScopedRegistryPolyfilled();
    const registry = new CustomElementRegistry();
    const tags = new Map<string, StaticValue>();
    for (const [name, element] of Object.entries(ctor.scopedElements)) {
      const tag = polyfilled ? `${name}-scoped-${++aliases}` : name;
      registry.define(tag, element);
      tags.set(name, unsafeStatic(tag));
    }
    scope = { registry, tags, polyfilled };
    scopes.set(ctor, scope);
  }
  return scope;
}

export function ScopedElementsMixin<T extends LitConstructor>(Base: T) {
  abstract class ScopedElementsHost extends Base {
    /** Internal elements by tag name, defined only in this component's shadow-root registry. */
    static scopedElements: Readonly<Record<string, CustomElementConstructor>> = {};

    /** The tag to render for an internal element (use with `html` from `lit/static-html.js`). */
    protected scopedTag(name: string): StaticValue {
      const tag = scopeOf(this.constructor as typeof ScopedElementsHost).tags.get(name);
      if (!tag) throw new Error(`<${this.localName}> has no scoped element "${name}"`);
      return tag;
    }

    protected override createRenderRoot(): HTMLElement | DocumentFragment {
      const ctor = this.constructor as typeof ScopedElementsHost & typeof LitElement;
      const { registry, polyfilled } = scopeOf(ctor);
      const root = this.attachShadow({
        ...ctor.shadowRootOptions,
        ...(polyfilled ? { registry } : { customElementRegistry: registry }),
      });
      this.renderOptions.creationScope = polyfilled
        ? (root as PolyfilledShadowRoot)
        : { importNode: (node, deep) => document.importNode(node, { selfOnly: !deep, customElementRegistry: registry }) };
      // Lit reuses the open shadow root attached above and adopts the styles.
      return super.createRenderRoot();
    }
  }
  return ScopedElementsHost;
}
