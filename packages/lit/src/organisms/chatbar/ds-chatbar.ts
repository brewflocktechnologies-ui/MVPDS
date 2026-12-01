import { css, nothing, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, focusDelegatingShadowRoot } from '../../base/ds-element.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsBadge } from '../../atoms/badge/ds-badge.ts';
import { DsIcon } from '../../atoms/icon/ds-icon.ts';
import type { OpenChangeDetail } from '../../molecules/chat-launcher/ds-chat-launcher.ts';

export type ChatbarLayout = 'bar' | 'card';

/**
 * A chat trigger that is wider than a launcher: a brand-coloured `bar` (a tab
 * at the bottom of the page) or a `card` with a heading and a call to action.
 * Either way it is one toggle button (`aria-expanded`, `ds-open-change`). The
 * copy comes from the app (no default tenant text); `label` is the button's
 * accessible name when the visible text is not enough.
 *
 * @slot - The bar text, or the card heading.
 * @slot text - The card's supporting line.
 * @fires ds-open-change - After a toggle; `detail.open` is the new state.
 * @csspart control - The button.
 *
 * @tagname ds-chatbar
 */
export class DsChatbar extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-icon': DsIcon, 'ds-badge': DsBadge };
  static override shadowRootOptions = focusDelegatingShadowRoot;
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: inline-block;
      }
      .control {
        position: relative;
        display: flex;
        align-items: center;
        gap: var(--ds-spacing-s);
        inline-size: 100%;
        margin: 0;
        border: 0;
        font-family: var(--ds-font-family-base);
        text-align: start;
        cursor: pointer;
        transition: background-color var(--ds-motion-duration-fast) var(--ds-motion-easing-standard);
      }
      .control:focus-visible {
        outline: var(--ds-focus-width) solid var(--ds-color-focus-stroke-outer);
        outline-offset: var(--ds-stroke-width-thick);
      }
      .bar {
        min-block-size: var(--ds-size-control-height);
        padding-block: var(--ds-spacing-s);
        padding-inline: var(--ds-spacing-l);
        border-start-start-radius: var(--ds-radius-large);
        border-start-end-radius: var(--ds-radius-large);
        background-color: var(--ds-color-brand-background);
        color: var(--ds-color-foreground-on-brand);
        box-shadow: var(--ds-shadow-8);
        font-size: var(--ds-font-size-300);
        font-weight: var(--ds-font-weight-semibold);
      }
      .bar:hover {
        background-color: var(--ds-color-brand-background-hover);
      }
      .card {
        flex-direction: column;
        align-items: stretch;
        gap: var(--ds-spacing-m);
        inline-size: calc(var(--ds-spacing-xxxl) * 8);
        padding: var(--ds-spacing-l);
        border: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
        border-radius: var(--ds-radius-xlarge);
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-foreground-1);
        box-shadow: var(--ds-shadow-16);
      }
      .label {
        flex: 1 1 auto;
        min-inline-size: 0;
      }
      .card .label {
        font-size: var(--ds-font-size-400);
        font-weight: var(--ds-font-weight-semibold);
        line-height: var(--ds-line-height-400);
      }
      .text {
        color: var(--ds-color-foreground-2);
        font-size: var(--ds-font-size-300);
        line-height: var(--ds-line-height-300);
      }
      .cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--ds-spacing-s);
        min-block-size: var(--ds-size-control-height);
        padding-inline: var(--ds-spacing-control-padding-x);
        border-radius: var(--ds-radius-control);
        background-color: var(--ds-color-brand-background);
        color: var(--ds-color-foreground-on-brand);
        font-size: var(--ds-font-size-300);
        font-weight: var(--ds-font-weight-semibold);
      }
      .card:hover .cta {
        background-color: var(--ds-color-brand-background-hover);
      }
      .icon {
        font-size: var(--ds-font-size-500);
      }
      /* Closed, the bar opens upwards: the chevron points up. */
      :host(:not([open])) .chevron {
        transform: scale(1, -1);
      }
      .badge {
        position: absolute;
        inset-block-start: calc(-1 * var(--ds-spacing-xs));
        inset-inline-end: calc(-1 * var(--ds-spacing-xs));
      }
      @media (prefers-reduced-motion: reduce) {
        .control {
          transition: none;
        }
      }
    `,
  ];

  @property({ reflect: true }) accessor layout: ChatbarLayout = 'bar';
  @property({ type: Boolean, reflect: true }) accessor open = false;
  /** Accessible name; defaults to the visible text. */
  @property() accessor label = '';
  /** The card's button text. */
  @property({ attribute: 'cta-label' }) accessor ctaLabel = 'Chat now';
  @property({ type: Number }) accessor unread = 0;
  @property({ attribute: 'unread-label' }) accessor unreadLabel = '{count} unread';

  #toggle(): void {
    this.open = !this.open;
    emit<OpenChangeDetail>(this, 'ds-open-change', { open: this.open });
  }

  protected override render(): TemplateResult {
    const icon = this.scopedTag('ds-icon');
    const badge = this.scopedTag('ds-badge');
    const card = this.layout === 'card';
    const unread =
      this.unread > 0 && !this.open
        ? html`<${badge} class="badge" count=${this.unread} label=${this.unreadLabel.replace('{count}', String(this.unread))}></${badge}>`
        : nothing;
    return html`<button
      part="control"
      class="control ${card ? 'card' : 'bar'}"
      type="button"
      aria-expanded=${String(this.open)}
      aria-label=${this.label || nothing}
      @click=${this.#toggle}
    >
      ${card
        ? html`<span class="label"><slot></slot></span>
            <span class="text"><slot name="text"></slot></span>
            <span class="cta" aria-hidden="true">${this.ctaLabel}<${icon} name="send"></${icon}></span>`
        : html`<${icon} class="icon" name="message-circle"></${icon}>
            <span class="label"><slot></slot></span>
            <${icon} name="chevron-down" class="chevron"></${icon}>`}
      ${unread}
    </button>`;
  }
}
