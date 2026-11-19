/**
 * Launcher chunk: defines `<ds-chat-widget-v1>` (the only global tag; its
 * internals are scoped) and mounts it for the loader.
 *
 * Fonts: `@font-face` does not apply inside shadow roots, so when a design
 * system ships web fonts (Phase 4: uploaded, served from our CDN, namespaced
 * `ds-<system>-<family>`), their rules are injected once into the light DOM
 * here, before mounting. Today's systems use system font stacks only, so
 * nothing is injected.
 */
import { DsChatWidget, WIDGET_TAG, type WidgetOptions } from './widget';

export type { WidgetOptions };

export function mountChatWidget(options: WidgetOptions): DsChatWidget {
  if (!customElements.get(WIDGET_TAG)) customElements.define(WIDGET_TAG, DsChatWidget);
  const widget = document.createElement(WIDGET_TAG) as DsChatWidget;
  widget.options = options;
  document.body.append(widget);
  return widget;
}
