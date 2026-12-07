/**
 * `<ds-chat-widget-v1>`: the in-page part of the chat embed.
 *
 * - Shadow DOM, with the design system's tokens and an `all: initial` reset
 *   applied to an inner `.ds-root` (`@ds/engine/embed`), never to `:host`, so
 *   host rules on the tag can't restyle it. Its internals (the launcher and
 *   its icon button) are scoped elements.
 * - Mode: `light` / `dark`, or `system`, which follows `prefers-color-scheme`
 *   live; changes are re-applied here and sent to the panel.
 * - The conversation panel is an iframe on our origin, created on first open.
 *   Messages to and from it use the typed protocol (exact origin and window).
 *   If it isn't ready within `PANEL_READY_TIMEOUT_MS`, the widget closes again.
 * - Keyboard: the launcher opens with Enter or Space and focus moves into the
 *   panel; Escape (in the page or the panel) closes it and focus returns to
 *   the launcher.
 * - No inline styles: the panel's size is a `data-size` class styled here.
 * - The launcher's hint (`data-hint`, `data-hint-*`) shows until the visitor
 *   first opens the chat; it stays hidden after the panel closes again.
 */
import { css, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { getSystemMode, resolveMode, watchSystemMode } from '@ds/engine';
import { applyEmbedTokens, EMBED_ROOT_CLASS } from '@ds/engine/embed';
import { DsChatLauncher, ScopedElementsMixin, type OpenChangeDetail } from '@ds/lit';
import type { CanonicalTokenMap, ColorMode } from '@ds/tokens';
import { panelUrl, type EmbedConfig } from './config';
import { envelope, isAuthToken, listen, parsePanelMessage, type LoaderMessage, type PanelMessage, type PanelSize } from './protocol';

export const WIDGET_TAG = 'ds-chat-widget-v1';
export const PANEL_READY_TIMEOUT_MS = 8000;
const LABEL = 'Chat';

/** Passed to the host's `getToken()`. `refresh`: the last token was rejected or is about to expire, so don't return a cached one. */
export interface TokenRequest {
  refresh: boolean;
}

export type GetToken = (request: TokenRequest) => string | undefined | Promise<string | undefined>;

export interface WidgetOptions extends EmbedConfig {
  /** Published design-system version (from `current.json`). */
  version: string;
  tokens: Record<ColorMode, CanonicalTokenMap>;
  /** CDN base URL; the panel is served from its origin. */
  base: string;
  /** The host's session token source: a short-lived JWT its backend gets from our token endpoint. */
  getToken?: GetToken;
}

export class DsChatWidget extends ScopedElementsMixin(LitElement) {
  static override readonly scopedElements = { 'ds-chat-launcher': DsChatLauncher };
  static override readonly styles = css`
    :host {
      display: contents;
    }
    /* Covers the viewport (inset by the margin) without catching pointer events,
       so the panel can shrink to fit any viewport without viewport units. */
    .dock {
      position: fixed;
      inset: var(--ds-spacing-xxl);
      z-index: 2147483000;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      justify-content: flex-end;
      gap: var(--ds-spacing-m);
      pointer-events: none;
    }
    .dock > * {
      flex-shrink: 0;
      pointer-events: auto;
    }
    .dock > .panel {
      display: block;
      flex-shrink: 1;
      inline-size: calc(var(--ds-spacing-xxxl) * 12);
      block-size: calc(var(--ds-spacing-xxxl) * 18);
      min-block-size: 0;
      max-inline-size: 100%;
      border: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
      border-radius: var(--ds-radius-surface);
      box-shadow: var(--ds-shadow-16);
      background-color: var(--ds-color-surface-canvas);
    }
    /* Expanded is wider only: the height stays, as in ds-chat-panel's own expanded state. */
    .dock > .panel[data-size='large'] {
      inline-size: calc(var(--ds-spacing-xxxl) * 20);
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
  @state() private accessor panelSize: PanelSize = 'regular';
  /** The visitor has opened the chat (or sent a message): the hint is retired. */
  @state() private accessor hintRetired = false;

  @query('iframe') private accessor frame!: HTMLIFrameElement | null;
  @query('.dock > .launcher') private accessor launcher!: DsChatLauncher | null;

  #panelOrigin = '';
  #readyTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #cleanup: (() => void)[] = [];
  /** Numbers the panel's token requests, so only the latest answer reaches it. */
  #tokenRequests = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    const { mode, base } = this.options;
    this.#panelOrigin = new URL(base).origin;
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
    clearTimeout(this.#readyTimer);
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
    return html`<div class=${EMBED_ROOT_CLASS} dir=${this.options.dir ?? nothing}>
      <div class="dock">
        ${this.panelSrc
          ? html`<iframe
              class="panel"
              title=${LABEL}
              src=${this.panelSrc}
              data-size=${this.panelSize}
              ?hidden=${!(this.open && this.panelReady)}
            ></iframe>`
          : nothing}
        ${this.#renderLauncher()}
      </div>
    </div>`;
  }

  #renderLauncher(): TemplateResult {
    const launcher = this.scopedTag('ds-chat-launcher');
    const hint = this.hintRetired ? undefined : this.options.hint;
    return html`<${launcher}
      class="launcher"
      .label=${LABEL}
      .open=${this.open}
      .hint=${hint?.text ?? ''}
      .hintTrigger=${hint?.trigger ?? 'hover'}
      .hintPlacement=${hint?.placement ?? 'start'}
      .hintArrow=${hint?.arrow ?? true}
      .hintTone=${hint?.tone ?? 'inverse'}
      .hintShape=${hint?.shape ?? 'rounded'}
      .hintSize=${hint?.size ?? 'sm'}
      .hintOutline=${hint?.outline ?? false}
      .hintElevation=${hint?.elevation ?? 'medium'}
      @ds-open-change=${this.#onOpenChange}
    ></${launcher}>`;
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
    if (event.detail.open) void this.#open();
    else this.#close();
  }

  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !event.isComposing && this.open) {
      event.stopPropagation();
      this.#close();
    }
  };

  async #open(): Promise<void> {
    this.open = true;
    this.hintRetired = true; // the hint led the visitor here; it does not come back when the panel closes
    if (this.panelReady) {
      await this.#focusPanel();
      return;
    }
    this.panelSrc ??= this.#createPanelSrc();
    this.#readyTimer ??= setTimeout(() => this.#panelFailed(), PANEL_READY_TIMEOUT_MS);
  }

  #close(): void {
    this.open = false;
    this.launcher?.focus();
  }

  /** The panel never became ready (blocked, offline, CSP): close, and drop the frame so the next open retries. */
  #panelFailed(): void {
    this.#readyTimer = undefined;
    console.error(`[ds-chat] the conversation panel did not load within ${PANEL_READY_TIMEOUT_MS / 1000} s.`);
    this.panelSrc = undefined;
    if (this.open) this.#close();
  }

  async #focusPanel(): Promise<void> {
    await this.updateComplete; // the iframe is visible
    this.frame?.focus();
    // WebKit only moves focus into a cross-origin frame through its window.
    this.frame?.contentWindow?.focus();
    this.#post({ type: 'open' });
  }

  async #onPanelMessage(message: PanelMessage): Promise<void> {
    switch (message.type) {
      case 'ready':
        clearTimeout(this.#readyTimer);
        this.#readyTimer = undefined;
        this.panelReady = true;
        this.#post({ type: 'mode', mode: this.mode }); // in case it changed while the panel loaded
        if (this.open) await this.#focusPanel();
        break;
      case 'resize':
        this.panelSize = message.size;
        break;
      case 'close':
        this.#close();
        break;
      case 'visitor-message':
        this.hintRetired = true;
        break;
      case 'token-request':
      case 'auth-refresh':
        await this.#sendToken({ refresh: message.type === 'auth-refresh' });
        break;
    }
  }

  /**
   * Hands the host's token to the panel, or tells it there is none. Only the
   * answer to the latest request is forwarded: a slow `getToken()` that
   * resolves after a newer one is dropped. The token is never logged or stored here.
   */
  async #sendToken(request: TokenRequest): Promise<void> {
    const sequence = ++this.#tokenRequests;
    let token: unknown;
    try {
      token = await this.options.getToken?.(request);
    } catch {
      if (sequence === this.#tokenRequests) console.error('[ds-chat] the host page could not provide a session token (getToken failed).');
    }
    if (sequence !== this.#tokenRequests) return;
    this.#post(isAuthToken(token) ? { type: 'auth', token } : { type: 'auth-unavailable' });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    [WIDGET_TAG]: DsChatWidget;
  }
}
