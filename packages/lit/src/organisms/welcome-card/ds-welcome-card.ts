import { css, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, slotHasContent } from '../../base/ds-element.ts';
import { brandGradient } from '../../base/brand-gradient.ts';
import { closeIcon } from '../../base/icons.ts';
import type { IconName } from '../../base/icon-glyphs.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsButton } from '../../atoms/button/ds-button.ts';
import { DsIcon } from '../../atoms/icon/ds-icon.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';
import {
  DsWelcomeHero,
  type HeroAvatar,
  type WelcomeHeroAlign,
  type WelcomeHeroHeadingSize,
} from '../../molecules/welcome-hero/ds-welcome-hero.ts';

/**
 * `card`: the hero on the brand fill and a card with a heading, the reply time and a button.
 * `plain`: the hero and one large card-coloured start button on the brand fill.
 * `boxed`: the logo on the brand fill, then one card holding the hero and a large brand start button.
 */
export type WelcomeCardLayout = 'card' | 'plain' | 'boxed';

/**
 * `bands` (default): the hero and the footer on solid brand fills, the gradient only behind the start action.
 * `gradient`: one brand gradient behind the whole card, at `gradient.brand.angle`.
 */
export type WelcomeCardFill = 'bands' | 'gradient';

/**
 * The first screen of a chat panel before a conversation starts: a hero on the
 * brand gradient (`color.brand.background` toward
 * `color.brand.background-gradient-end`), a "Start a conversation" card with
 * the expected reply time, and a close button. `focus()` focuses the start
 * button, the card's main action.
 *
 * `layout` picks how the start action sits on the card (see `WelcomeCardLayout`):
 * `plain` and `boxed` put the start label and the reply time inside one large
 * button and leave out `start-heading`. `align`, `icon`, `heading-size` and
 * `clamp` go to the hero.
 *
 * `fill="gradient"` puts one brand gradient behind the whole card, as the chat
 * platform's `bgGradient` did. It is opt-in: the contrast gate checks
 * `color.foreground.on-brand` against every stop, but axe cannot measure text
 * over a gradient, so the default keeps text on solid bands, and with the
 * gradient the footer sits on a solid pill in the gradient's end colour.
 *
 * @slot logo - A logo for the hero.
 * @slot footer - Under the card, e.g. a "powered by" line.
 * @fires ds-start - The start button was pressed.
 * @fires ds-close - The close button was pressed.
 * @csspart card - The welcome card.
 *
 * @tagname ds-welcome-card
 */
export class DsWelcomeCard extends ScopedElementsMixin(DsElement) {
  static override readonly scopedElements = {
    'ds-welcome-hero': DsWelcomeHero,
    'ds-button': DsButton,
    'ds-icon-button': DsIconButton,
    'ds-icon': DsIcon,
  };
  static override readonly styles = [
    DsElement.styles,
    css`
      /* The card fills whatever height its container gives the host (a panel body, a flex column). */
      :host {
        display: flex;
        flex-direction: column;
      }
      /*
       * Three bands, so that no text sits on the gradient (axe cannot measure contrast over one): the hero on solid
       * color.brand.background, the gradient behind the start card, and the footer on solid gradient-end.
       */
      .card {
        position: relative;
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        background-color: var(--ds-color-brand-background);
        color: var(--ds-color-foreground-on-brand);
        font-family: var(--ds-font-family-base);
      }
      .top {
        padding-block-start: var(--ds-spacing-xxl);
        padding-inline: var(--ds-spacing-xxl);
      }
      .middle {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        padding-block-start: var(--ds-spacing-xl);
        padding-inline: var(--ds-spacing-xxl);
        /* Always top to bottom: the bands above and below are solid, so any other angle would show seams. */
        background-image: ${brandGradient(css`to bottom`)};
      }
      .bottom {
        padding-block-end: var(--ds-spacing-xxl);
        padding-inline: var(--ds-spacing-xxl);
        background-color: var(--ds-color-brand-background-gradient-end);
      }
      /* One gradient behind the whole card; the bands go clear. */
      :host([fill='gradient']) .card {
        background-image: ${brandGradient()};
      }
      :host([fill='gradient']) :is(.middle, .bottom) {
        background-color: transparent;
        background-image: none;
      }
      .close {
        position: absolute;
        inset-block-start: var(--ds-spacing-s);
        inset-inline-end: var(--ds-spacing-s);
      }
      .close::part(control) {
        color: var(--ds-color-foreground-on-brand);
      }
      .close::part(control):hover {
        background-color: transparent;
      }
      .start {
        display: flex;
        flex-direction: column;
        gap: var(--ds-spacing-s);
        margin-block-start: auto;
        padding: var(--ds-spacing-l);
        border-radius: var(--ds-radius-large);
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-foreground-1);
        box-shadow: var(--ds-shadow-8);
      }
      .start-heading {
        margin: 0;
        font-size: var(--ds-font-size-400);
        font-weight: var(--ds-font-weight-semibold);
        line-height: var(--ds-line-height-400);
      }
      .reply-time {
        margin: 0;
        color: var(--ds-color-foreground-2);
        font-size: var(--ds-font-size-200);
        line-height: var(--ds-line-height-200);
      }
      :host([align='center']) .start {
        text-align: center;
      }
      /* plain and boxed: one large button holding the start label and the reply time. */
      .cta {
        display: flex;
        align-items: center;
        gap: var(--ds-spacing-m);
        inline-size: 100%;
        margin: 0;
        margin-block-start: auto;
        padding-block: var(--ds-spacing-l);
        padding-inline: var(--ds-spacing-xl);
        border: 0;
        border-radius: var(--ds-radius-xlarge);
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-foreground-1);
        box-shadow: var(--ds-shadow-8);
        font-family: var(--ds-font-family-base);
        text-align: start;
        cursor: pointer;
        transition: box-shadow var(--ds-motion-duration-fast) var(--ds-motion-easing-standard);
      }
      .cta:hover {
        box-shadow: var(--ds-shadow-16);
      }
      .cta:focus-visible {
        outline: var(--ds-focus-width) solid var(--ds-color-focus-stroke-outer);
        outline-offset: var(--ds-stroke-width-thick);
      }
      .cta-icon {
        display: inline-flex;
        flex-shrink: 0;
        color: var(--ds-color-brand-foreground);
        font-size: var(--ds-font-size-600);
      }
      .cta-text {
        display: flex;
        flex-direction: column;
        min-inline-size: 0;
      }
      .cta-label {
        font-size: var(--ds-font-size-400);
        font-weight: var(--ds-font-weight-bold);
        line-height: var(--ds-line-height-400);
      }
      .cta-sub {
        color: var(--ds-color-foreground-2);
        font-size: var(--ds-font-size-200);
        line-height: var(--ds-line-height-200);
      }
      /* boxed: the hero and the start button on one card, the button in the brand colours. */
      .box {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        justify-content: space-between;
        gap: var(--ds-spacing-xl);
        padding: var(--ds-spacing-xl);
        border-radius: var(--ds-radius-xlarge);
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-foreground-1);
        box-shadow: var(--ds-shadow-8);
      }
      .box .cta {
        background-color: var(--ds-color-brand-background);
        color: var(--ds-color-foreground-on-brand);
        box-shadow: none;
      }
      .box .cta:hover {
        background-color: var(--ds-color-brand-background-hover);
      }
      .box :is(.cta-icon, .cta-sub) {
        color: var(--ds-color-foreground-on-brand);
      }
      @media (prefers-reduced-motion: reduce) {
        .cta {
          transition: none;
        }
      }
      .footer {
        padding-block-start: var(--ds-spacing-xl);
        color: var(--ds-color-foreground-on-brand);
        font-size: var(--ds-font-size-200);
        text-align: center;
      }
      /*
       * Over the whole-card gradient the footer text gets a solid pill in the gradient's end colour (gated against
       * color.foreground.on-brand), so its contrast is fixed and measurable rather than depending on where it lands.
       */
      :host([fill='gradient']) .footer slot {
        display: inline-block;
        padding-block: var(--ds-spacing-xxs);
        padding-inline: var(--ds-spacing-m);
        border-radius: var(--ds-radius-circular);
        background-color: var(--ds-color-brand-background-gradient-end);
      }
    `,
  ];

  @property() accessor heading = '';
  @property() accessor description = '';
  @property({ attribute: false }) accessor avatars: HeroAvatar[] = [];
  @property({ attribute: 'avatars-label' }) accessor avatarsLabel = '';
  @property({ attribute: 'start-heading' }) accessor startHeading = 'Start a conversation';
  /** E.g. "Typically replies in 5 minutes". Empty: hidden. */
  @property({ attribute: 'reply-time' }) accessor replyTime = '';
  @property({ attribute: 'start-label' }) accessor startLabel = 'Send us a message';
  @property({ attribute: 'close-label' }) accessor closeLabel = 'Close chat';
  /** Hides the close button (when the card is not in a closable panel). */
  @property({ type: Boolean, attribute: 'hide-close' }) accessor hideClose = false;
  @property({ reflect: true }) accessor layout: WelcomeCardLayout = 'card';
  /** `bands` (text on solid fills) or one brand `gradient` behind the whole card. */
  @property({ reflect: true }) accessor fill: WelcomeCardFill = 'bands';
  /** Centres the hero (and, in `card`, the start card's text). */
  @property({ reflect: true }) accessor align: WelcomeHeroAlign = 'start';
  /** Registry icon in the logo's place while the `logo` slot is empty. Empty: none. */
  @property() accessor icon: IconName | '' = '';
  @property({ attribute: 'heading-size' }) accessor headingSize: WelcomeHeroHeadingSize = 'md';
  /** Heading at most three lines and description at most two, ending in an ellipsis. */
  @property({ type: Boolean }) accessor clamp = false;
  /** Registry icon on the start button. */
  @property({ attribute: 'start-icon' }) accessor startIcon: IconName = 'send';

  @state() private accessor hasFooter = false;

  /** Focuses the start button (e.g. when the panel holding the card opens). */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('.start-button')?.focus(options);
  }

  #start(): void {
    emit(this, 'ds-start', null);
  }

  /** The hero: everything (`card`, `plain`), the logo only on the brand fill, or the text on the box (`boxed`). */
  #renderHero(part: 'all' | 'logo' | 'text'): TemplateResult {
    const hero = this.scopedTag('ds-welcome-hero');
    const text = part !== 'logo';
    return html`<${hero}
      tone=${part === 'text' ? 'surface' : 'brand'}
      align=${this.align}
      heading-size=${this.headingSize}
      ?clamp=${this.clamp}
      .icon=${part === 'text' ? '' : this.icon}
      .heading=${text ? this.heading : ''}
      .description=${text ? this.description : ''}
      .avatars=${text ? this.avatars : []}
      .avatarsLabel=${this.avatarsLabel}
      >${part === 'text' ? nothing : html`<slot name="logo" slot="logo"></slot>`}</${hero}
    >`;
  }

  /** `plain` and `boxed`: one large button with the start label and the reply time. */
  #renderCta(): TemplateResult {
    const icon = this.scopedTag('ds-icon');
    return html`<button class="cta start-button" type="button" @click=${this.#start}>
      <${icon} class="cta-icon" name=${this.startIcon}></${icon}>
      <span class="cta-text"
        ><span class="cta-label">${this.startLabel}</span>${this.replyTime
          ? html`<span class="cta-sub">${this.replyTime}</span>`
          : nothing}</span
      >
    </button>`;
  }

  #renderStartCard(): TemplateResult {
    const button = this.scopedTag('ds-button');
    const icon = this.scopedTag('ds-icon');
    return html`<section class="start" aria-labelledby=${this.startHeading ? 'start-heading' : nothing}>
      ${this.startHeading ? html`<h3 id="start-heading" class="start-heading">${this.startHeading}</h3>` : nothing}
      ${this.replyTime ? html`<p class="reply-time">${this.replyTime}</p>` : nothing}
      <${button} class="start-button" variant="primary" full-width @click=${this.#start}
        ><${icon} slot="icon" name=${this.startIcon}></${icon}>${this.startLabel}</${button}
      >
    </section>`;
  }

  protected override render(): TemplateResult {
    const iconButton = this.scopedTag('ds-icon-button');
    const boxed = this.layout === 'boxed';
    let middle: TemplateResult;
    if (boxed) middle = html`<div class="box">${this.#renderHero('text')}${this.#renderCta()}</div>`;
    else middle = this.layout === 'plain' ? this.#renderCta() : this.#renderStartCard();
    return html`<div part="card" class="card">
      ${this.hideClose
        ? nothing
        : html`<${iconButton} class="close" variant="subtle" .label=${this.closeLabel} @click=${() => emit(this, 'ds-close', null)}
            >${closeIcon}</${iconButton}
          >`}
      <div class="top">${this.#renderHero(boxed ? 'logo' : 'all')}</div>
      <div class="middle">
        ${middle}
      </div>
      <div class="bottom">
        <div class="footer" ?hidden=${!this.hasFooter}>
          <slot name="footer" @slotchange=${(e: Event) => (this.hasFooter = slotHasContent(e.target as HTMLSlotElement))}></slot>
        </div>
      </div>
    </div>`;
  }
}
