import { css, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, slotHasContent } from '../../base/ds-element.ts';
import { attentionStyles, type AttentionMotion } from '../../base/attention.ts';
import { closeIcon } from '../../base/icons.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsIcon } from '../../atoms/icon/ds-icon.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';
import { DsGreetInput, type GreetInputLayout } from '../../molecules/greet-input/ds-greet-input.ts';

export type GreetMediaAlign = 'start' | 'center' | 'end';

/**
 * A greeting that pops up above the launcher ("Hi! Need help with your
 * order?"). The text is a button that opens the chat (`ds-open`); the close
 * button dismisses it (`ds-dismiss`). With `input` it adds a `ds-greet-input`, so
 * a visitor can type their first message right away (`ds-greet-submit` bubbles
 * out; `input-layout` places its send button). When to show it is the app's
 * decision; `open` shows it with a short transition (none under reduced motion).
 *
 * `media-align` places the media at the inline start, centre or end, and
 * `media-motion` plays a short motion on it when the greeting opens (a few
 * times, then still; never under reduced motion).
 *
 * @slot media - An image or icon above the heading (default: a sparkles icon).
 * @fires ds-open - The greeting was activated.
 * @fires ds-dismiss - The close button was pressed.
 * @csspart window - The card.
 *
 * @tagname ds-greet-window
 */
export class DsGreetWindow extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-icon-button': DsIconButton, 'ds-icon': DsIcon, 'ds-greet-input': DsGreetInput };
  static override styles = [
    DsElement.styles,
    attentionStyles,
    css`
      :host {
        display: block;
      }
      .window {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: var(--ds-spacing-m);
        inline-size: calc(var(--ds-spacing-xxxl) * 10);
        max-inline-size: 100%;
        padding: var(--ds-spacing-xl);
        border: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
        border-radius: var(--ds-radius-xlarge);
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-foreground-1);
        box-shadow: var(--ds-shadow-16);
        font-family: var(--ds-font-family-base);
        transition:
          opacity var(--ds-motion-duration-slow) var(--ds-motion-easing-standard),
          transform var(--ds-motion-duration-slow) var(--ds-motion-easing-emphasized),
          visibility var(--ds-motion-duration-slow);
      }
      :host(:not([open])) .window {
        visibility: hidden;
        opacity: 0;
        transform: translateY(var(--ds-spacing-m));
      }
      .close {
        position: absolute;
        inset-block-start: var(--ds-spacing-xs);
        inset-inline-end: var(--ds-spacing-xs);
      }
      .body {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--ds-spacing-xs);
        margin: 0;
        padding: 0;
        padding-inline-end: var(--ds-spacing-xl);
        border: 0;
        border-radius: var(--ds-radius-medium);
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .body:focus-visible {
        outline: var(--ds-focus-width) solid var(--ds-color-focus-stroke-outer);
        outline-offset: var(--ds-stroke-width-thick);
      }
      .media {
        display: inline-flex;
        color: var(--ds-color-brand-foreground);
        font-size: var(--ds-font-size-700);
      }
      :host([media-align='center']) .media {
        align-self: center;
      }
      :host([media-align='end']) .media {
        align-self: flex-end;
      }
      .media ::slotted(img) {
        display: block;
        max-block-size: calc(var(--ds-size-control-height) * 2);
        border-radius: var(--ds-radius-medium);
      }
      .heading {
        font-size: var(--ds-font-size-400);
        font-weight: var(--ds-font-weight-semibold);
        line-height: var(--ds-line-height-400);
      }
      .text {
        color: var(--ds-color-foreground-2);
        font-size: var(--ds-font-size-300);
        line-height: var(--ds-line-height-300);
      }
      @media (prefers-reduced-motion: reduce) {
        .window {
          transition: none;
        }
      }
    `,
  ];

  @property({ type: Boolean, reflect: true }) accessor open = false;
  @property() accessor heading = '';
  @property() accessor text = '';
  /** Adds a first-message field. */
  @property({ type: Boolean }) accessor input = false;
  @property() accessor placeholder = 'Write your message…';
  @property({ attribute: 'dismiss-label' }) accessor dismissLabel = 'Dismiss';
  /** The first-message field's layout: send button inside the pill (`joined`) or beside it. */
  @property({ attribute: 'input-layout' }) accessor inputLayout: GreetInputLayout = 'joined';
  /** Where the media sits on the inline axis. */
  @property({ attribute: 'media-align', reflect: true }) accessor mediaAlign: GreetMediaAlign = 'start';
  /** A short motion on the media when the greeting opens (`none`: still). */
  @property({ attribute: 'media-motion' }) accessor mediaMotion: AttentionMotion = 'none';

  @state() private accessor hasMedia = false;

  protected override render(): TemplateResult {
    const iconButton = this.scopedTag('ds-icon-button');
    const icon = this.scopedTag('ds-icon');
    const greet = this.scopedTag('ds-greet-input');
    return html`<div part="window" class="window" role="region" aria-label=${this.heading || this.text} aria-hidden=${this.open ? 'false' : 'true'}>
      <${iconButton} class="close" variant="subtle" size="small" .label=${this.dismissLabel} @click=${() => emit(this, 'ds-dismiss', null)}
        >${closeIcon}</${iconButton}
      >
      <button class="body" type="button" @click=${() => emit(this, 'ds-open', null)}>
        <span class="media" aria-hidden="true" data-attention=${this.open ? this.mediaMotion : 'none'}>
          <slot name="media" @slotchange=${(e: Event) => (this.hasMedia = slotHasContent(e.target as HTMLSlotElement))}></slot>
          ${this.hasMedia ? nothing : html`<${icon} name="sparkles"></${icon}>`}
        </span>
        ${this.heading ? html`<span class="heading">${this.heading}</span>` : nothing}
        ${this.text ? html`<span class="text">${this.text}</span>` : nothing}
      </button>
      ${this.input ? html`<${greet} .placeholder=${this.placeholder} .layout=${this.inputLayout}></${greet}>` : nothing}
    </div>`;
  }
}
