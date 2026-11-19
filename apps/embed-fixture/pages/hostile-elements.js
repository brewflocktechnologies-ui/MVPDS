// The host page's own components, defined globally under the same tag names
// the widget uses internally. Scoped registries must keep them apart.
class HostButton extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: 'open' }).innerHTML =
      '<style>button { font: 700 24px serif; color: #fff; background: #f00; border: 6px solid #000; border-radius: 0; }</style><button><slot></slot></button>';
  }
}
customElements.define('ds-button', HostButton);
customElements.define('ds-icon-button', class extends HostButton {});
customElements.define('ds-chat-launcher', class extends HostButton {});
