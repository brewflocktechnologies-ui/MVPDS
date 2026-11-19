/**
 * Scoped custom element registry support detection (dependency-free, so the
 * embed loader can run it before deciding what to fetch).
 *
 * Native scoped registries (`new CustomElementRegistry()`, `attachShadow({
 * customElementRegistry })`, `registry.initialize()`) are Baseline since
 * Oct 2026: Chrome 146, Safari 26, Firefox 159. Older browsers load
 * `@webcomponents/scoped-custom-element-registry`, which implements the earlier
 * proposal (`attachShadow({ registry })`, `shadowRoot.importNode`).
 */

/** Global the polyfill installs; its presence means the polyfilled API is active. */
const POLYFILL_MARKER = 'CustomElementRegistryPolyfill';

/** True when the browser implements the standard scoped registry API. */
export function hasNativeScopedRegistries(): boolean {
  return typeof CustomElementRegistry === 'function' && 'initialize' in CustomElementRegistry.prototype;
}

/** True once the polyfill has been installed (it then owns `window.customElements`). */
export function isScopedRegistryPolyfilled(): boolean {
  return POLYFILL_MARKER in window;
}

/** True when neither the native API nor the polyfill is available yet. */
export function needsScopedRegistryPolyfill(): boolean {
  return !hasNativeScopedRegistries() && !isScopedRegistryPolyfilled();
}
