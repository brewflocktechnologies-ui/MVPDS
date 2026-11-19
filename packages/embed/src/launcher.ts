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
import { DsChatWidget, WIDGET_TAG, type GetToken, type WidgetOptions } from './widget';

export type { GetToken, WidgetOptions };

/** Mounts the widget, once per page: a second call returns the existing one. */
export function mountChatWidget(options: WidgetOptions): DsChatWidget {
  const existing = document.querySelector(WIDGET_TAG);
  if (existing) return existing;
  if (!customElements.get(WIDGET_TAG)) customElements.define(WIDGET_TAG, DsChatWidget);
  const widget = document.createElement(WIDGET_TAG);
  widget.options = options;
  document.body.append(widget);
  return widget;
}
