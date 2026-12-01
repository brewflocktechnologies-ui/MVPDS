import { css, html, nothing, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { DsElement } from '../../base/ds-element.ts';

export type MessageSender = 'own' | 'other';

/**
 * One chat message. `sender="own"` sits at the inline end on the brand fill;
 * `sender="other"` sits at the inline start on the card surface. The author is
 * always available to screen readers, and shown visually for others.
 *
 * @slot - Message content.
 *
 * @tagname ds-message-bubble
 */
export class DsMessageBubble extends DsElement {
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: block;
      }
      .row {
        display: flex;
        justify-content: flex-start;
      }
      .row.own {
        justify-content: flex-end;
      }
      .bubble {
        display: flex;
        flex-direction: column;
        gap: var(--ds-spacing-xxs);
        max-inline-size: 80%;
        padding-block: var(--ds-spacing-s);
        padding-inline: var(--ds-spacing-m);
        border: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
        border-radius: var(--ds-radius-large);
        border-end-start-radius: var(--ds-radius-small);
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-foreground-1);
        font-family: var(--ds-font-family-base);
        font-size: var(--ds-font-size-300);
        line-height: var(--ds-line-height-300);
        overflow-wrap: anywhere;
      }
      /* Messages keep their line breaks (Shift+Enter in the composer). */
      .text {
        white-space: pre-wrap;
      }
      .own .bubble {
        border-color: transparent;
        border-end-start-radius: var(--ds-radius-large);
        border-end-end-radius: var(--ds-radius-small);
        background-color: var(--ds-color-brand-background);
        color: var(--ds-color-foreground-on-brand);
      }
      .author {
        color: var(--ds-color-foreground-2);
        font-size: var(--ds-font-size-200);
        font-weight: var(--ds-font-weight-semibold);
        line-height: var(--ds-line-height-200);
      }
      .time {
        align-self: flex-end;
        font-size: var(--ds-font-size-200);
        line-height: var(--ds-line-height-200);
      }
    `,
  ];

  @property({ reflect: true }) accessor sender: MessageSender = 'other';
  /** Who wrote the message; visually hidden for your own messages. */
  @property() accessor author = '';
  /** Display time, already formatted for the reader's locale. */
  @property() accessor time = '';

  protected override render(): TemplateResult {
    const own = this.sender === 'own';
    return html`<div class=${classMap({ row: true, own })}>
      <div class="bubble" part="bubble">
        ${this.author ? html`<span class=${own ? 'visually-hidden' : 'author'}>${this.author}</span>` : nothing}
        <div class="text"><slot></slot></div>
        ${this.time ? html`<span class="time">${this.time}</span>` : nothing}
      </div>
    </div>`;
  }
}
