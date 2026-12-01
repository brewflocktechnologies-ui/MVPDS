import { css, html, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { DsElement } from '../../base/ds-element.ts';

/** Up to two initials, one per word, safe for any script (no split surrogate pairs). */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toLocaleUpperCase();
}

/**
 * Avatar (`<ds-avatar name="Ada Lovelace" src="…">`): an image, or initials
 * when there is no image (or it fails to load). Announced as an image named
 * `name`; `decorative` hides it when the name is already shown next to it.
 *
 * @tagname ds-avatar
 */
export class DsAvatar extends DsElement {
  static override styles = [
    DsElement.styles,
    css`
      :host {
        display: inline-flex;
        flex-shrink: 0;
        vertical-align: middle;
      }
      .avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        inline-size: var(--ds-size-control-height);
        block-size: var(--ds-size-control-height);
        overflow: hidden;
        border-radius: var(--ds-radius-circular);
        background-color: var(--ds-color-brand-background);
        color: var(--ds-color-foreground-on-brand);
        font-family: var(--ds-font-family-base);
        font-size: var(--ds-font-size-200);
        font-weight: var(--ds-font-weight-semibold);
        line-height: 1;
        user-select: none;
      }
      img {
        inline-size: 100%;
        block-size: 100%;
        object-fit: cover;
      }
    `,
  ];

  @property() accessor name = '';
  @property() accessor src = '';
  @property({ type: Boolean, reflect: true }) accessor decorative = false;

  @state() private accessor failedSrc = '';

  protected override render(): TemplateResult {
    const hidden = this.decorative || !this.name.trim();
    const image = this.src && this.src !== this.failedSrc;
    return html`<span
      class="avatar"
      part="avatar"
      role=${hidden ? nothing : 'img'}
      aria-label=${hidden ? nothing : this.name}
      aria-hidden=${hidden ? 'true' : nothing}
    >
      ${image
        ? html`<img src=${this.src} alt="" @error=${() => (this.failedSrc = this.src)} />`
        : html`<span aria-hidden="true">${initialsOf(this.name)}</span>`}
    </span>`;
  }
}
