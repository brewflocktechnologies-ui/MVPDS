import { css, type LitElement, type TemplateResult } from 'lit';
import { property, queryAll, state } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, focusDelegatingShadowRoot } from '../../base/ds-element.ts';
import type { FieldValueDetail } from '../../atoms/field/ds-field-element.ts';
import { sendIcon } from '../../base/icons.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';
import { DsTextarea } from '../../atoms/textarea/ds-textarea.ts';

/** `detail` of `ds-send`. */
export interface SendDetail {
  text: string;
}

/**
 * Message composer: a growing textarea and a send button. Enter sends,
 * Shift+Enter inserts a newline, and Enter while an IME is composing is left
 * to the IME. Whitespace-only messages are not sent.
 *
 * @fires ds-send - With the trimmed `detail.text`; the field is then cleared.
 *
 * @tagname ds-chat-composer
 */
export class DsChatComposer extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-textarea': DsTextarea, 'ds-icon-button': DsIconButton };
  static override shadowRootOptions = focusDelegatingShadowRoot;
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: block;
      }
      .composer {
        display: flex;
        align-items: flex-end;
        gap: var(--ds-spacing-s);
        padding: var(--ds-spacing-m);
        background-color: var(--ds-color-surface-raised);
        border-block-start: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
      }
      .message {
        flex: 1 1 auto;
      }
      .message::part(control) {
        field-sizing: content;
        max-block-size: calc(var(--ds-line-height-300) * 5 + var(--ds-spacing-s) * 2);
        resize: none;
      }
      .icon-svg:dir(rtl) {
        transform: scaleX(-1);
      }
    `,
  ];

  /** Accessible name of the message field. */
  @property() accessor label = 'Message';
  @property({ attribute: 'send-label' }) accessor sendLabel = 'Send';
  @property() accessor placeholder = '';
  @property({ type: Boolean, reflect: true }) accessor disabled = false;

  @state() private accessor text = '';

  @queryAll('.message, .send') private accessor parts!: NodeListOf<LitElement>;

  /** Also waits for the inner field and button, so e.g. `focus()` after enabling lands in the field. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    const inner = await Promise.all([...this.parts].map((el) => el.updateComplete));
    return done && inner.every(Boolean);
  }

  protected override render(): TemplateResult {
    const textarea = this.scopedTag('ds-textarea');
    const button = this.scopedTag('ds-icon-button');
    return html`<div class="composer" part="composer">
      <${textarea}
        class="message"
        hide-label
        rows="1"
        .label=${this.label}
        .placeholder=${this.placeholder}
        .value=${this.text}
        ?disabled=${this.disabled}
        @ds-input=${this.#onInput}
        @keydown=${this.#onKeydown}
      ></${textarea}>
      <${button}
        class="send"
        variant="primary"
        .label=${this.sendLabel}
        ?disabled=${this.disabled || !this.text.trim()}
        @click=${this.#send}
      >${sendIcon}</${button}>
    </div>`;
  }

  /** Focuses the message field. */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('.message')?.focus(options);
  }

  #onInput(event: CustomEvent<FieldValueDetail>): void {
    event.stopPropagation();
    this.text = event.detail.value;
  }

  #onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.#send();
  }

  #send(): void {
    const text = this.text.trim();
    if (this.disabled || !text) return;
    emit<SendDetail>(this, 'ds-send', { text });
    this.text = '';
  }
}
