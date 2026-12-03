import { css, nothing, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, focusDelegatingShadowRoot } from '../../base/ds-element.ts';
import { attentionStyles, type AttentionMotion } from '../../base/attention.ts';
import { chatIcon, closeIcon } from '../../base/icons.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsBadge } from '../../atoms/badge/ds-badge.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';
import { DsTooltip, type TooltipPlacement } from '../../atoms/tooltip/ds-tooltip.ts';

/** `detail` of `ds-open-change`. */
export interface OpenChangeDetail {
  open: boolean;
}

/**
 * Floating chat launcher: a round toggle button on the brand fill (a gradient
 * toward `color.brand.background-gradient-end`, flat unless the design system
 * sets it). It reports its state through `aria-expanded` and keeps one
 * accessible name (`label`).
 *
 * `unread` shows a count badge at the top inline-end corner while closed;
 * `unread-label` is what screen readers hear (`{count}` is replaced). `hint`
 * shows a short tooltip on hover and focus ("Chat with us"), at the inline start
 * unless `hint-placement` says otherwise. `attention` plays a short motion
 * (`pulse`, `bounce`, `float`, `wiggle`) while closed to draw the eye: a few
 * times, then still, and never under reduced motion.
 *
 * @fires ds-open-change - After a user toggle; `detail.open` is the new state.
 * @csspart badge - The unread badge.
 *
 * @tagname ds-chat-launcher
 */
export class DsChatLauncher extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-icon-button': DsIconButton, 'ds-badge': DsBadge, 'ds-tooltip': DsTooltip };
  static override shadowRootOptions = focusDelegatingShadowRoot;
  static override styles = [
    DsElement.styles,
    attentionStyles,
    css`
      :host {
        position: relative;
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
        background-image: linear-gradient(
          to bottom,
          var(--ds-color-brand-background),
          var(--ds-color-brand-background-gradient-end)
        );
        transition:
          transform var(--ds-motion-duration-normal) var(--ds-motion-easing-emphasized),
          background-color var(--ds-motion-duration-fast) var(--ds-motion-easing-standard);
      }
      .launcher::part(control):hover,
      .launcher::part(control):active {
        background-image: none;
      }
      .launcher::part(control):hover {
        transform: scale(1.05);
      }
      .launcher::part(icon) {
        font-size: var(--ds-font-size-600);
      }
      .badge {
        position: absolute;
        inset-block-start: calc(-1 * var(--ds-spacing-xxs));
        inset-inline-end: calc(-1 * var(--ds-spacing-xxs));
        pointer-events: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .launcher::part(control) {
          transition: none;
        }
        .launcher::part(control):hover {
          transform: none;
        }
      }
    `,
  ];

  @property({ type: Boolean, reflect: true }) accessor open = false;
  /** Accessible name; the open state is conveyed by `aria-expanded`. */
  @property() accessor label = 'Chat';
  /** Unread messages, shown as a badge while closed. */
  @property({ type: Number }) accessor unread = 0;
  /** Spoken badge text; `{count}` is replaced by the number. */
  @property({ attribute: 'unread-label' }) accessor unreadLabel = '{count} unread';
  /** Short tooltip shown on hover and focus. Empty: none. */
  @property() accessor hint = '';
  /** Where the hint shows; logical, so `start` and `end` follow the text direction. */
  @property({ attribute: 'hint-placement' }) accessor hintPlacement: TooltipPlacement = 'start';
  /** A short motion while closed that draws the eye (`none`: still). */
  @property() accessor attention: AttentionMotion = 'none';

  protected override render(): TemplateResult {
    const button = this.scopedTag('ds-icon-button');
    const launcher = html`<${button} class="launcher" variant="primary" .label=${this.label} .expanded=${this.open} @click=${this.#toggle}
      >${this.open ? closeIcon : chatIcon}</${button}
    >`;
    const badge = this.scopedTag('ds-badge');
    const tooltip = this.scopedTag('ds-tooltip');
    // The wrappers stay while open (only the tooltip text and the motion change), so toggling never re-creates the focused button.
    return html`<span data-attention=${this.open ? 'none' : this.attention}
        >${this.hint ? html`<${tooltip} text=${this.open ? '' : this.hint} placement=${this.hintPlacement}>${launcher}</${tooltip}>` : launcher}</span
      >
      ${this.unread > 0 && !this.open
        ? html`<${badge}
            class="badge"
            part="badge"
            count=${this.unread}
            label=${this.unreadLabel.replace('{count}', String(this.unread))}
          ></${badge}>`
        : nothing}`;
  }

  #toggle(): void {
    this.open = !this.open;
    emit<OpenChangeDetail>(this, 'ds-open-change', { open: this.open });
  }
}
