import { css, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { html } from 'lit/static-html.js';
import { DsElement, slotHasContent } from '../../base/ds-element.ts';
import { ScopedElementsMixin } from '../../base/scoped-elements.ts';
import { DsAvatar } from '../avatar/ds-avatar.ts';

export interface HeroAvatar {
  name: string;
  src?: string;
}

export type WelcomeHeroTone = 'brand' | 'surface';

/**
 * The top of a welcome card: an optional logo, a heading, a short description
 * and a row of overlapping team avatars ("who you will talk to").
 *
 * `tone="brand"` (default) is for the brand-coloured welcome card: text on
 * `color.foreground.on-brand`. `tone="surface"` uses the normal text colours.
 * The avatar row is one image group named `avatars-label`.
 *
 * @slot logo - A logo image.
 * @slot - Extra content under the description.
 * @csspart hero - The hero block.
 *
 * @tagname ds-welcome-hero
 */
export class DsWelcomeHero extends ScopedElementsMixin(DsElement) {
  static override scopedElements = { 'ds-avatar': DsAvatar };
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: block;
      }
      .hero {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--ds-spacing-s);
        font-family: var(--ds-font-family-base);
      }
      .brand {
        color: var(--ds-color-foreground-on-brand);
      }
      .surface {
        color: var(--ds-color-foreground-1);
      }
      .logo ::slotted(img) {
        display: block;
        max-block-size: calc(var(--ds-size-control-height) * 1.25);
      }
      .heading {
        margin: 0;
        font-size: var(--ds-font-size-600);
        font-weight: var(--ds-font-weight-bold);
        line-height: var(--ds-line-height-600);
      }
      .description {
        margin: 0;
        font-size: var(--ds-font-size-300);
        line-height: var(--ds-line-height-300);
      }
      .surface .description {
        color: var(--ds-color-foreground-2);
      }
      .avatars {
        display: flex;
        padding-inline-start: var(--ds-spacing-s);
      }
      .member {
        margin-inline-start: calc(-1 * var(--ds-spacing-s));
        border-radius: var(--ds-radius-circular);
        box-shadow: 0 0 0 var(--ds-stroke-width-thick) var(--ds-color-surface-card);
      }
      /* Initials on the card surface, so they stand out on the brand fill as well as on a surface. */
      .member::part(avatar) {
        background-color: var(--ds-color-surface-card);
        color: var(--ds-color-brand-foreground);
      }
    `,
  ];

  @property() accessor heading = '';
  @property() accessor description = '';
  @property({ attribute: false }) accessor avatars: HeroAvatar[] = [];
  /** Accessible name of the avatar row, e.g. "Our support team". */
  @property({ attribute: 'avatars-label' }) accessor avatarsLabel = '';
  @property({ reflect: true }) accessor tone: WelcomeHeroTone = 'brand';

  @state() private accessor hasLogo = false;

  protected override render(): TemplateResult {
    const avatar = this.scopedTag('ds-avatar');
    const names = this.avatars.map((a) => a.name).join(', ');
    return html`<div part="hero" class=${classMap({ hero: true, [this.tone]: true })}>
      <span class="logo" ?hidden=${!this.hasLogo}
        ><slot name="logo" @slotchange=${(e: Event) => (this.hasLogo = slotHasContent(e.target as HTMLSlotElement))}></slot
      ></span>
      ${this.heading ? html`<h2 class="heading">${this.heading}</h2>` : nothing}
      ${this.description ? html`<p class="description">${this.description}</p>` : nothing}
      ${this.avatars.length
        ? html`<div class="avatars" role="img" aria-label=${this.avatarsLabel || names}>
            ${repeat(
              this.avatars,
              (a) => a.name,
              (a) => html`<${avatar} class="member" decorative .name=${a.name} .src=${a.src ?? ''}></${avatar}>`,
            )}
          </div>`
        : nothing}
      <slot></slot>
    </div>`;
  }
}
