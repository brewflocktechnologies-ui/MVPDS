/**
 * `<ds-chat-widget-v1>`: the in-page part of the chat embed.
 *
 * - Shadow DOM, with the design system's tokens and inherited-property resets
 *   applied to an inner `.ds-root` (`@ds/engine/embed`), never to `:host`, so
 *   host rules on the tag can't restyle it. Its internals (the launcher and
 *   its icon button) live in scoped registries.
 * - Mode: `light` / `dark`, or `system`, which follows `prefers-color-scheme`
 *   live; changes are re-applied here and sent to the panel.
 * - The conversation panel is an iframe on our origin, created on first open.
 *   Messages to and from it use the typed protocol (exact origin and window).
 * - Keyboard: the launcher opens with Enter or Space and focus moves into the
 *   panel; Escape (in the page or the panel) closes it and focus returns to
 *   the launcher.
 */
import { css, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { html } from 'lit/static-html.js';
import { getSystemMode, resolveMode, watchSystemMode } from '@ds/engine';
import { applyEmbedTokens, EMBED_ROOT_CLASS } from '@ds/engine/embed';
import { DsChatLauncher, ScopedElementsMixin, type OpenChangeDetail } from '@ds/lit';
import type { CanonicalTokenMap, ColorMode } from '@ds/tokens';
import { panelUrl, type EmbedConfig } from './config';
import { envelope, isAuthToken, listen, parsePanelMessage, type LoaderMessage, type PanelMessage } from './protocol';

export const WIDGET_TAG = 'ds-chat-widget-v1';

export interface WidgetOptions extends EmbedConfig {
  /** Published design-system version (from `current.json`). */
  version: string;
  tokens: Record<ColorMode, CanonicalTokenMap>;
  /** CDN base URL; the panel is served from its origin. */
  base: string;
  /** Host-supplied session token (stub auth). */
  getToken?: () => string | undefined | Promise<string | undefined>;
  /** Accessible name of the launcher and the panel. Default "Chat". */
  label?: string;
}

export class DsChatWidget extends ScopedElementsMixin(LitElement) {
  static override scopedElements = { 'ds-chat-launcher': DsChatLauncher };
  static override styles = css`
    :host {
      display: contents;
    }
    .dock {
      position: fixed;
      inset-block-end: var(--ds-spacing-xxl);
      inset-inline-end: var(--ds-spacing-xxl);
      z-index: 2147483000;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: var(--ds-spacing-m);
    }
    .panel {
      display: block;
      inline-size: calc(var(--ds-spacing-xxxl) * 12);
      block-size: calc(var(--ds-spacing-xxxl) * 18);
      max-inline-size: calc(100vw - var(--ds-spacing-xxl) * 2);
      max-block-size: calc(100dvh - var(--ds-spacing-xxl) * 3 - var(--ds-size-control-height) * 1.5);
      border: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
      border-radius: var(--ds-radius-surface);
      box-shadow: var(--ds-shadow-16);
      background-color: var(--ds-color-surface-canvas);
    }
    [hidden] {
      display: none !important;
    }
  `;

  @property({ attribute: false }) accessor options!: WidgetOptions;

  @state() private accessor open = false;
  @state() private accessor mode: ColorMode = 'light';
  /** The panel iframe's URL, set on first open; the frame then stays (with its conversation). */
  @state() private accessor panelSrc: string | undefined = undefined;
  @state() private accessor panelReady = false;
  @state() private accessor panelSize: { inlineSize: number; blockSize: number } | undefined = undefined;

  @query('iframe') private accessor frame!: HTMLIFrameElement | null;
  @query('.launcher') private accessor launcher!: DsChatLauncher | null;

  #cleanup: (() => void)[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    const { mode } = this.options;
    this.mode = resolveMode(mode, getSystemMode());
    if (mode === 'system') this.#cleanup.push(watchSystemMode((systemMode) => (this.mode = systemMode)));
    this.#cleanup.push(
      listen({ origin: this.#panelOrigin, source: () => this.frame?.contentWindow }, parsePanelMessage, (message) => this.#onPanelMessage(message)),
    );
    this.addEventListener('keydown', this.#onKeydown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this.#cleanup.splice(0)) stop();
    this.removeEventListener('keydown', this.#onKeydown);
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('mode') || changed.has('options')) {
      applyEmbedTokens(this.renderRoot as ShadowRoot, this.options.tokens[this.mode], this.mode);
    }
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has('mode') && this.panelReady) this.#post({ type: 'mode', mode: this.mode });
  }

  protected override render(): TemplateResult {
    const launcher = this.scopedTag('ds-chat-launcher');
    const label = this.options.label ?? 'Chat';
    const size = this.panelSize && { inlineSize: `${this.panelSize.inlineSize}px`, blockSize: `${this.panelSize.blockSize}px` };
    return html`<div class=${EMBED_ROOT_CLASS} dir=${this.options.dir ?? nothing}>
      <div class="dock">
        ${this.panelSrc
          ? html`<iframe
              class="panel"
              title=${label}
              src=${this.panelSrc}
              style=${styleMap(size ?? {})}
              ?hidden=${!(this.open && this.panelReady)}
            ></iframe>`
          : nothing}
        <${launcher} class="launcher" .label=${label} .open=${this.open} @ds-open-change=${this.#onOpenChange}></${launcher}>
      </div>
    </div>`;
  }

  get #panelOrigin(): string {
    return new URL(this.options.base).origin;
  }

  /** Later mode changes go over the protocol: changing `src` would reload the conversation. */
  #createPanelSrc(): string {
    const { system, version, dir, base } = this.options;
    return panelUrl(new URL(base), { system, version, mode: this.mode, dir, origin: location.origin }).href;
  }

  #post(message: LoaderMessage): void {
    this.frame?.contentWindow?.postMessage(envelope(message), this.#panelOrigin);
  }

  #onOpenChange(event: CustomEvent<OpenChangeDetail>): void {
    event.stopPropagation();
    if (event.detail.open) this.#open();
    else this.#close();
  }

  #onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.open) {
      event.stopPropagation();
      this.#close();
    }
  };

  async #open(): Promise<void> {
    this.open = true;
    this.panelSrc ??= this.#createPanelSrc();
    if (this.panelReady) await this.#focusPanel();
  }

  #close(): void {
    this.open = false;
    this.launcher?.focus();
  }

  async #focusPanel(): Promise<void> {
    await this.updateComplete; // the iframe is visible
    this.frame?.focus();
    this.#post({ type: 'open' });
  }

  async #onPanelMessage(message: PanelMessage): Promise<void> {
    switch (message.type) {
      case 'ready':
        this.panelReady = true;
        this.#post({ type: 'mode', mode: this.mode }); // in case it changed while the panel loaded
        if (this.open) await this.#focusPanel();
        break;
      case 'resize':
        this.panelSize = { inlineSize: message.inlineSize, blockSize: message.blockSize };
        break;
      case 'close':
        this.#close();
        break;
      case 'token-request': {
        const token = await this.options.getToken?.();
        if (isAuthToken(token)) this.#post({ type: 'auth', token });
        break;
      }
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [WIDGET_TAG]: DsChatWidget;
  }
}
