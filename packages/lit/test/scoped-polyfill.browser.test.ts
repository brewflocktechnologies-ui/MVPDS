/**
 * Scoped registries through the polyfill (pre-2026 browsers), forced by hiding
 * the native API. The page defines its own `ds-icon-button` natively BEFORE
 * the polyfill loads, which the polyfill alone cannot scope; the mixin's
 * aliasing keeps the component's internals isolated anyway.
 */
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from '@vitest/browser/context';
import { DsChatComposer, DsChatLauncher, DsIconButton, hasNativeScopedRegistries, isScopedRegistryPolyfilled } from '../src';
import { ensureScopedRegistries } from '../src/base/polyfill';
import { mount, settle } from './fixture';

class PageIconButton extends HTMLElement {}

describe('scoped registries (polyfill)', () => {
  it('loads the polyfill only when the native API is missing', async () => {
    expect(hasNativeScopedRegistries()).toBe(true);
    delete (CustomElementRegistry.prototype as { initialize?: unknown }).initialize;
    customElements.define('ds-icon-button', PageIconButton); // the page, before our script
    await ensureScopedRegistries();
    expect(isScopedRegistryPolyfilled()).toBe(true);
    customElements.define('ds-chat-launcher', DsChatLauncher);
    customElements.define('ds-chat-composer', DsChatComposer);
  });

  it("keeps the launcher's internal icon button isolated from the page's", async () => {
    const launcher = await mount<DsChatLauncher>('<ds-chat-launcher></ds-chat-launcher>');
    const inner = launcher.shadowRoot!.querySelector('.launcher')!;
    expect(inner).toBeInstanceOf(DsIconButton);
    expect(inner.localName).not.toBe('ds-icon-button');
    expect(document.createElement('ds-icon-button')).toBeInstanceOf(PageIconButton);

    await userEvent.click(page.getByRole('button', { name: 'Chat' }));
    await settle(launcher);
    expect(launcher.open).toBe(true);
  });

  it('form-associated internals (the composer textarea) work under the polyfill', async () => {
    const composer = await mount<DsChatComposer>('<ds-chat-composer></ds-chat-composer>');
    const sent = vi.fn();
    composer.addEventListener('ds-send', (e) => sent((e as CustomEvent).detail));
    await userEvent.type(page.getByRole('textbox', { name: 'Message' }), 'Hello{Enter}');
    expect(sent).toHaveBeenCalledWith({ text: 'Hello' });
  });
});
