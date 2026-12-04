import { css, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html } from 'lit/static-html.js';
import { DsElement, emit, slotHasContent } from '../../base/ds-element.ts';
import { brandGradient } from '../../base/brand-gradient.ts';
import { closeIcon } from '../../base/icons.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsButton } from '../../atoms/button/ds-button.ts';
import { DsIcon } from '../../atoms/icon/ds-icon.ts';
import { DsIconButton } from '../../atoms/icon-button/ds-icon-button.ts';
import { DsWelcomeHero, type HeroAvatar } from '../../molecules/welcome-hero/ds-welcome-hero.ts';

/**
 * The first screen of a chat panel before a conversation starts: a hero on the
 * brand gradient (`color.brand.background` toward
 * `color.brand.background-gradient-end`), a "Start a conversation" card with
 * the expected reply time, and a close button. `focus()` focuses the start
 * button, the card's main action.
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
  static override scopedElements = {
    'ds-welcome-hero': DsWelcomeHero,
    'ds-button': DsButton,
    'ds-icon-button': DsIconButton,
    'ds-icon': DsIcon,
  };
  static override styles = [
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
      .footer {
        padding-block-start: var(--ds-spacing-xl);
        color: var(--ds-color-foreground-on-brand);
        font-size: var(--ds-font-size-200);
        text-align: center;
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

  @state() private accessor hasFooter = false;

  /** Focuses the start button (e.g. when the panel holding the card opens). */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('.start-button')?.focus(options);
  }

  protected override render(): TemplateResult {
    const hero = this.scopedTag('ds-welcome-hero');
    const button = this.scopedTag('ds-button');
    const iconButton = this.scopedTag('ds-icon-button');
    const icon = this.scopedTag('ds-icon');
    return html`<div part="card" class="card">
      ${this.hideClose
        ? nothing
        : html`<${iconButton} class="close" variant="subtle" .label=${this.closeLabel} @click=${() => emit(this, 'ds-close', null)}
            >${closeIcon}</${iconButton}
          >`}
      <div class="top">
        <${hero} tone="brand" .heading=${this.heading} .description=${this.description} .avatars=${this.avatars}
          .avatarsLabel=${this.avatarsLabel}><slot name="logo" slot="logo"></slot></${hero}>
      </div>
      <div class="middle">
        <section class="start" aria-labelledby="start-heading">
          <h3 id="start-heading" class="start-heading">${this.startHeading}</h3>
          ${this.replyTime ? html`<p class="reply-time">${this.replyTime}</p>` : nothing}
          <${button} class="start-button" variant="primary" full-width @click=${() => emit(this, 'ds-start', null)}
            ><${icon} slot="icon" name="send"></${icon}>${this.startLabel}</${button}
          >
        </section>
      </div>
      <div class="bottom">
        <div class="footer" ?hidden=${!this.hasFooter}>
          <slot name="footer" @slotchange=${(e: Event) => (this.hasFooter = slotHasContent(e.target as HTMLSlotElement))}></slot>
        </div>
      </div>
    </div>`;
  }
}
