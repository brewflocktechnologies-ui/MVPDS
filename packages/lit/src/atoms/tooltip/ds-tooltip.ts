import { css, html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { DsElement } from '../../base/ds-element.ts';

export type TooltipPlacement = 'top' | 'bottom' | 'start' | 'end';
export type TooltipTrigger = 'hover' | 'manual';

/**
 * A short text bubble next to the element it wraps
 * (`<ds-tooltip text="Chat with us"><ds-chat-launcher></ds-chat-launcher></ds-tooltip>`).
 *
 * With `trigger="hover"` (default) it opens while the wrapped element is hovered
 * or focused, and Escape closes it. With `trigger="manual"` the `open` attribute
 * alone decides (a greeting next to a launcher). `placement` is logical:
 * `start` and `end` follow the text direction.
 *
 * The bubble has `role="tooltip"`. `aria-describedby` cannot reach into a shadow
 * root, so the text is given to the wrapped element as its `ariaDescription`
 * (unless it already has one).
 *
 * @slot - The element the tooltip describes.
 * @csspart tooltip - The bubble.
 *
 * @tagname ds-tooltip
 */
export class DsTooltip extends DsElement {
  static override styles = [
    DsElement.styles,
    css`
      :host {
        position: relative;
        display: inline-flex;
        vertical-align: middle;
      }
      .anchor {
        position: absolute;
        z-index: 1;
        display: flex;
        pointer-events: none;
      }
      .top,
      .bottom {
        inset-inline: 0;
        justify-content: center;
      }
      .top {
        inset-block-end: 100%;
        padding-block-end: var(--ds-spacing-s);
      }
      .bottom {
        inset-block-start: 100%;
        padding-block-start: var(--ds-spacing-s);
      }
      .start,
      .end {
        inset-block: 0;
        align-items: center;
      }
      .start {
        inset-inline-end: 100%;
        padding-inline-end: var(--ds-spacing-s);
      }
      .end {
        inset-inline-start: 100%;
        padding-inline-start: var(--ds-spacing-s);
      }
      .tooltip {
        inline-size: max-content;
        max-inline-size: calc(var(--ds-spacing-xxxl) * 8);
        padding-block: var(--ds-spacing-xs);
        padding-inline: var(--ds-spacing-s);
        border-radius: var(--ds-radius-medium);
        background-color: var(--ds-color-foreground-1);
        color: var(--ds-color-surface-card);
        box-shadow: var(--ds-shadow-8);
        font-family: var(--ds-font-family-base);
        font-size: var(--ds-font-size-200);
        font-weight: var(--ds-font-weight-regular);
        line-height: var(--ds-line-height-200);
        text-align: start;
        opacity: 0;
        transition: opacity var(--ds-motion-duration-fast) var(--ds-motion-easing-standard);
      }
      :host([open]) .tooltip {
        opacity: 1;
      }
      @media (prefers-reduced-motion: reduce) {
        .tooltip {
          transition: none;
        }
      }
    `,
  ];

  @property() accessor text = '';
  @property({ reflect: true }) accessor placement: TooltipPlacement = 'top';
  @property({ reflect: true }) accessor trigger: TooltipTrigger = 'hover';
  @property({ type: Boolean, reflect: true }) accessor open = false;

  /** The element whose `ariaDescription` this tooltip set (cleared again when it changes). */
  #described: Element | null = null;

  constructor() {
    super();
    this.addEventListener('pointerenter', () => this.#show());
    this.addEventListener('pointerleave', () => this.#hide());
    this.addEventListener('focusin', () => this.#show());
    this.addEventListener('focusout', () => this.#hide());
    this.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.open && this.trigger === 'hover') {
        this.open = false;
        event.stopPropagation();
      }
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#describe(null);
  }

  #show(): void {
    if (this.trigger === 'hover' && this.text) this.open = true;
  }

  #hide(): void {
    if (this.trigger === 'hover') this.open = false;
  }

  #describe(target: Element | null): void {
    if (this.#described && this.#described !== target && this.#described.ariaDescription === this.#lastText) {
      this.#described.ariaDescription = null;
    }
    this.#described = target;
    if (target && (!target.ariaDescription || target.ariaDescription === this.#lastText)) target.ariaDescription = this.text || null;
    this.#lastText = this.text;
  }

  #lastText = '';

  #onSlotChange = (event: Event): void => {
    const [first] = (event.target as HTMLSlotElement).assignedElements({ flatten: true });
    this.#describe(first ?? null);
  };

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('text') && this.#described) this.#describe(this.#described);
  }

  protected override render(): TemplateResult {
    return html`<slot @slotchange=${this.#onSlotChange}></slot>
      <span class="anchor ${this.placement}" ?hidden=${!this.text}
        ><span part="tooltip" class="tooltip" role="tooltip" aria-hidden=${this.open ? 'false' : 'true'}>${this.text}</span></span
      >`;
  }
}
