import { css, nothing, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsAvatar } from '../../molecules/avatar/ds-avatar.ts';
import { DsElement, emit } from '../../base/ds-element.ts';
import { closeIcon } from '../../base/icons.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';

/**
 * Conversation header: avatar, heading, an optional status line and a close
 * button.
 *
 * @fires ds-close - When the close button is activated.
 *
 * @tagname ds-chat-header
 */
export class DsChatHeader extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-avatar': DsAvatar, 'ds-icon-button': DsIconButton };
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: block;
      }
      .header {
        display: flex;
        align-items: center;
        gap: var(--ds-spacing-m);
        padding-block: var(--ds-spacing-m);
        padding-inline: var(--ds-spacing-l) var(--ds-spacing-s);
        background-color: var(--ds-color-surface-raised);
        color: var(--ds-color-foreground-1);
        border-block-end: var(--ds-stroke-width-thin) solid var(--ds-color-stroke-2);
        font-family: var(--ds-font-family-base);
      }
      .text {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        min-inline-size: 0;
      }
      .heading {
        margin: 0;
        overflow: hidden;
        font-size: var(--ds-font-size-400);
        font-weight: var(--ds-font-weight-semibold);
        line-height: var(--ds-line-height-400);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .status {
        margin: 0;
        color: var(--ds-color-foreground-2);
        font-size: var(--ds-font-size-200);
        line-height: var(--ds-line-height-200);
      }
    `,
  ];

  @property() accessor heading = '';
  /** Secondary line, e.g. who is answering or availability. */
  @property() accessor status = '';
  @property({ attribute: 'avatar-src' }) accessor avatarSrc = '';
  @property({ attribute: 'close-label' }) accessor closeLabel = 'Close chat';

  protected override render(): TemplateResult {
    const avatar = this.scopedTag('ds-avatar');
    const button = this.scopedTag('ds-icon-button');
    return html`<header class="header" part="header">
      <${avatar} decorative .name=${this.heading} .src=${this.avatarSrc}></${avatar}>
      <div class="text">
        <h2 class="heading">${this.heading}</h2>
        ${this.status ? html`<p class="status">${this.status}</p>` : nothing}
      </div>
      <${button} class="close" variant="subtle" .label=${this.closeLabel} @click=${this.#close}>${closeIcon}</${button}>
    </header>`;
  }

  #close(): void {
    emit(this, 'ds-close', null);
  }
}
