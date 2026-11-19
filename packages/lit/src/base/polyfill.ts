/// <reference path="./vendor.d.ts" />
/**
 * Loads the scoped custom element registry polyfill only when the browser
 * lacks the feature. Call (and await) it before the first scoped element
 * renders, ideally before any custom element is defined: the polyfill can
 * only wrap definitions made after it is installed.
 */
import { needsScopedRegistryPolyfill } from './scoped-registry';

let loading: Promise<void> | undefined;

export function ensureScopedRegistries(): Promise<void> {
  if (!needsScopedRegistryPolyfill()) return Promise.resolve();
  loading ??= import('@webcomponents/scoped-custom-element-registry').then(() => undefined);
  return loading;
}
