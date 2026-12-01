import { css, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, focusDelegatingShadowRoot } from '../../base/ds-element.ts';
import { chatIcon, closeIcon } from '../../base/icons.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';

/** `detail` of `ds-open-change`. */
export interface OpenChangeDetail {
  open: boolean;
}

/**
 * Floating chat launcher: a round, brand-filled toggle button. It reports its
 * state through `aria-expanded` and keeps one accessible name (`label`).
 *
 * @fires ds-open-change - After a user toggle; `detail.open` is the new state.
 *
 * @tagname ds-chat-launcher
 */
export class DsChatLauncher extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-icon-button': DsIconButton };
  static override shadowRootOptions = focusDelegatingShadowRoot;
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: inline-flex;
      }
      .launcher {
        border-radius: var(--ds-radius-circular);
        box-shadow: var(--ds-shadow-16);
      }
      .launcher::part(control) {
        min-block-size: calc(var(--ds-size-control-height) * 1.5);
        min-inline-size: calc(var(--ds-size-control-height) * 1.5);
        border-radius: var(--ds-radius-circular);
      }
      .launcher::part(icon) {
        font-size: var(--ds-font-size-600);
      }
    `,
  ];

  @property({ type: Boolean, reflect: true }) accessor open = false;
  /** Accessible name; the open state is conveyed by `aria-expanded`. */
  @property() accessor label = 'Chat';

  protected override render(): TemplateResult {
    const button = this.scopedTag('ds-icon-button');
    return html`<${button} class="launcher" variant="primary" .label=${this.label} .expanded=${this.open} @click=${this.#toggle}
      >${this.open ? closeIcon : chatIcon}</${button}
    >`;
  }

  #toggle(): void {
    this.open = !this.open;
    emit<OpenChangeDetail>(this, 'ds-open-change', { open: this.open });
  }
}
