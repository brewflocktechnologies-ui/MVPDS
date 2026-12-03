# Chat components: building a chat widget on `@ds/lit`

The chat widget's presentational components now live in `@ds/lit` as token-driven `ds-*` web
components, organised by atomic design (`packages/lit/src/{atoms,molecules,organisms,templates}`).
They hold no chat state, open no connections and carry no tenant copy: a chat product (for example
the chatwidget at `chatplatform/frontend/chatwidget`) keeps its store, socket and remote config, and
renders these components from that state.

Every visual value is a canonical `--ds-*` token. A tenant published in the Studio restyles all of
them, in light and dark, with no code change: set `data-ds-system` / `data-ds-mode` on an ancestor
(or use `@ds/engine/embed` inside a shadow root) and load that system's `tokens.css`.

See every component in the Lit Storybook (`pnpm storybook:lit`, :6007). **Templates / Chat widget**
is the whole widget assembled from them, with a mock agent. Its controls are the widget's
configuration, grouped like the chatwidget's settings (layout and trigger, launcher, chat bar and
card, greeting, welcome card, header and features, messages, composer, footer and end chat): copy,
features and variants. Its looks are not controls: they are the selected tenant's design system
(the Tenant, Theme and Mode toolbar).

## Components

| Tier | Component | Replaces (chatwidget) | Notes |
|---|---|---|---|
| Atom | `ds-icon` | `cw-icon` | Registry `iconNames`; 1em, `currentColor`; decorative unless `label`. No raw SVG input. |
| Atom | `ds-badge` | `cw-badge` | `count`, `max`, `tone`, `dot`, `pulse`, spoken `label`. |
| Atom | `ds-status-dot` | `cw-status-dot` | `status` online / away / busy / offline. |
| Atom | `ds-spinner` | chat-body spinner | Status region. |
| Atom | `ds-tooltip` | `cw-tooltip` | Wraps its anchor; hover / focus or `trigger="manual"`. |
| Atom | `ds-menu-item` | `cw-menu-item` | `role="menuitem"` on the host. |
| Atom | `ds-select` | `cw-form-field` (select) | Form-associated field. |
| Atom | `ds-button`, `ds-icon-button`, `ds-input`, `ds-textarea` | `cw-button`, `cw-form-field` | Contract components (React parity): `variant` primary / secondary / subtle, `size` small / medium. |
| Atom | `ds-typing-indicator` | `cw-typing-dots` | |
| Molecule | `ds-avatar` | `cw-avatar` | `size`, `presence`, `presence-label`. |
| Molecule | `ds-chat-launcher` | `cw-bubble` | `unread`, `hint`, `hint-placement`, `attention` (pulse / bounce / float / wiggle), brand gradient. |
| Molecule | `ds-chat-composer` | `cw-composer` | `attachments`, `emoji`, `busy`, `max-length`, `send-icon` (send / arrow-up), `insertText()`. |
| Molecule | `ds-message-bubble` | `cw-message-bubble` | `sender` own / other / system, `delivery`, `attachment` and `avatar` slots. |
| Molecule | `ds-menu` | `cw-attach-menu`, `cw-chat-menu` | Items are slotted `ds-menu-item`s. |
| Molecule | `ds-emoji-picker` | `cw-emoji-picker` | |
| Molecule | `ds-confirm-dialog` | `cw-confirm-dialog` | Native modal dialog. |
| Molecule | `ds-chat-footer` | `cw-chat-footer` | Content is slotted (no default brand). |
| Molecule | `ds-consent-banner` | chat-body consent note | |
| Molecule | `ds-greet-input` | `cw-greet-input` | |
| Molecule | `ds-welcome-hero` | `cw-welcome-hero` | |
| Molecule | `ds-quick-replies` | (new in the embed) | |
| Organism | `ds-chat-header` | `cw-chat-header` | `presence`, `expandable`; call / video / end buttons go in the `actions` slot. |
| Organism | `ds-message-list` | chat-body message list | `role="log"`; system bubbles serve as date dividers. |
| Organism | `ds-chat-panel` | `cw-chat-panel` | Slot shell: header, body, composer, footer, overlay. |
| Organism | `ds-chat-status` | chat-body boot / queued / offline-sent / closed views | |
| Organism | `ds-chat-form` | `cw-chat-form` + `cw-form-field` | Same schema shape (`id`, `title`, `subtitle`, `fields`). |
| Organism | `ds-welcome-card` | `cw-welcome-card` + `cw-welcome-cta` | |
| Organism | `ds-greet-window` | `cw-greet-window` | `media-align`, `media-motion`, `input`, `input-layout`, `placeholder`. |
| Organism | `ds-chatbar` | `cw-chatbar` | `layout` bar / card. |
| Organism | `ds-image-cropper` | `cw-image-cropper` | Pointer and keyboard; `ds-crop` gives a PNG data URL. |
| Template | `ds-chat-widget-layout` | `cw-widget-layout` | Slots `trigger`, `greet`, `panel`; `corner`, `position`. |

`cw-widget-root`, the store, the socket client, remote config loading and `CORE_STYLES` / `--cw-*`
tokens stay in the product (see below).

## Events

All events are `CustomEvent`s that bubble and cross shadow roots (`composed`).

| chatwidget | `@ds/lit` | Detail |
|---|---|---|
| `cw:toggle` | `ds-open-change` (launcher, chatbar) | `{ open }` |
| `cw:send` | `ds-send` (composer) | `{ text }` |
| `cw:draft-change` | `ds-draft-change` (composer) | `{ text }` |
| `cw:toggle-attach` | `ds-attach` (composer) | — |
| `cw:toggle-emoji` | `ds-emoji-toggle` (composer) | — |
| `cw:insert-emoji` | `ds-emoji` (emoji picker) | `{ emoji }` |
| `cw:trigger-file-select`, `cw:capture-screenshot`, `cw:download-transcript`, `cw:toggle-sounds` | `ds-select` (menu items) | `{ value }`: the app maps values to actions |
| `cw:close-popups` | `ds-close` (menu, emoji picker) | menu: `{ reason }` select / escape / outside |
| `cw:close-panel` | `ds-close` (header, welcome card) | — |
| `cw:toggle-expand` | `ds-expand-toggle` (header) | `{ expanded }` requested |
| `cw:open-menu`, `cw:voice-call`, `cw:video-call`, `cw:end-chat` | `click` on buttons the app puts in the header's `actions` slot | — |
| `cw:confirm-end`, `cw:confirm-cancel` | `ds-confirm`, `ds-cancel` (confirm dialog) | — |
| `cw:start-chat` | `ds-start` (welcome card) | — |
| `cw:field-change` | `ds-field-change` (chat form) | `{ formId, name, value }` |
| `cw:form-submit`, `cw:submit-prechat` / `-offline` / `-postchat` | `ds-form-submit` (chat form) | `{ formId, values }` |
| `cw:start-new` | `ds-start-new` (chat status) | — |
| `cw:dismiss-consent` | `ds-dismiss` (consent banner) | — |
| `cw:greet-dismiss` | `ds-dismiss` (greet window) | — |
| `cw:greet-submit` | `ds-greet-submit` (greet input) | `{ text }` |
| `cw:image-cropped`, `cw:send-cropped-image` | `ds-crop` (image cropper) | `{ dataUrl, shape, width, height }` |
| `cw:close` (cropper) | `ds-cancel` (image cropper) | — |

## Config keys become tokens

The chatwidget styled itself through ~190 per-tenant config keys written into inline styles. In the
design system the tenant's look is its published design system; components take no colour, size or
radius props. A tenant's existing config maps onto canonical tokens once, in the Studio:

| chatwidget config | Canonical token |
|---|---|
| `accentColor`, `bubble.bgColor`, `sendButtonBgActive`, `confirmBg` | `color.brand.background` (+ `-hover`, `-pressed`) |
| `headerTextColor` on the accent, `sendButtonColorActive` | `color.foreground.on-brand` |
| a second gradient colour (`bubble.gradient`, welcome `bgGradient`) | `color.brand.background-gradient-end` |
| `visitorBubbleBg`, `visitorBubbleColor` | `color.message.own.background`, `color.message.own.foreground` |
| `agentBubbleBg`, `agentBubbleColor` | `color.message.other.background`, `color.message.other.foreground` |
| `--cw-ink`, `modalMessageColor`, `inputTextColor` | `color.foreground.1` |
| `--cw-muted`, `inputPlaceholderColor`, `footerTextColor` | `color.foreground.2` / `.3` |
| `--cw-surface`, `modalCardBg`, `inputBg` | `color.surface.card`, `color.background.1` |
| `--cw-border`, `inputBorderColor` | `color.stroke.1` / `.2` |
| `inputFocusBorderColor` | `color.brand.stroke`, `color.focus.*` |
| `--cw-success` (online dot) | `color.status.presence` |
| badge `backgroundColor` | `color.status.danger.*` (or `tone="brand"`) |
| modal overlay `rgba(0,0,0,.4)` | `color.overlay.scrim` + `opacity.scrim` |
| `borderRadius`, `widgetBorderRadius`, `inputBorderRadius` | `radius.*` (`radius.control`, `radius.input`, `radius.xlarge`) |
| font sizes, paddings, gaps | `font.size.*`, `spacing.*` |
| `animationOpeningSec`, transition timings | `motion.duration.*`, `motion.easing.*` |

Behaviour keys stay props (copy and features are the product's per-widget configuration):

| chatwidget config | Design system |
|---|---|
| `bubble.idleAnim.type`, greet `iconAnimation` | `attention` on `ds-chat-launcher`, `media-motion` on `ds-greet-window`: plays three times (under five seconds, WCAG 2.2.2), pauses on hover and focus, never under reduced motion |
| `bubble.tooltip.text`, `.position` | `hint`, `hint-placement` (logical: start / end / top / bottom) |
| greet `iconAlign`, `inputBox.layout` (`integrated` / `separated`) | `media-align`, `input-layout` (`joined` / `separated`) |
| `sendIconType` (`send` / `arrow`) | `send-icon` (`send` / `arrow-up`) |
| `welcome.buttonSubtext` | `reply-time` on `ds-welcome-card` |
| voice / video call, close chat, pre- and post-chat | `actions` slot of `ds-chat-header`, `ds-menu` items, `ds-chat-form` schemas (the story has a post-chat rating) |

Not carried over: glass / backdrop blur, neon glow, inner shadow, outline rings and per-element
shadows (the contrast gate cannot check text on a translucent blurred surface), free gradient CSS,
hover scale factors, pixel offsets, arbitrary custom SVG launcher icons, and hard-coded tenant copy. Copy is props or slots on each component, with English defaults.

## The platform's embed panel

The chat embed's panel (`packages/embed/src/panel/panel.ts`, the iframe the loader opens) is built
from these components too, in a `ds-chat-panel` with `fill`: welcome (`ds-welcome-card`, greeting
the visitor by the session's verified `name`) → conversation (`ds-chat-header` with expand and a
"Chat options" `ds-menu`, `ds-message-list`, `ds-quick-replies`, `ds-chat-composer` with emoji and
image attachments cropped in `ds-image-cropper`) → closed (`ds-chat-status`, after
`ds-confirm-dialog` confirms "End chat") → welcome again. Expand asks the loader for the `large`
frame size. The host's backend already identified the visitor, so there is no pre-chat form. The
launcher and the panel are separate documents, so `ds-chat-widget-layout` is not used there: the
loader's own dock places the launcher and the frame.

## Rebuilding the product's root

`cw-widget-root` stays in the product and becomes a thin view over its store:

```html
<ds-chat-widget-layout corner="end">
  <ds-greet-window slot="greet" ...></ds-greet-window>
  <ds-chat-panel slot="panel" label="Chat with Acme" open>
    <ds-chat-header slot="header" heading="Acme support" presence="online" expandable>
      <ds-icon-button slot="actions" variant="subtle" label="Chat options"><ds-icon name="more-horizontal"></ds-icon></ds-icon-button>
    </ds-chat-header>
    <ds-message-list label="Conversation">…ds-message-bubble per message…</ds-message-list>
    <ds-chat-composer slot="composer" attachments emoji></ds-chat-composer>
    <ds-chat-footer slot="footer">Powered by …</ds-chat-footer>
  </ds-chat-panel>
  <ds-chat-launcher slot="trigger" label="Chat with Acme"></ds-chat-launcher>
</ds-chat-widget-layout>
```

- **State stays in the store.** Map store state to properties (`open`, `view` → which body,
  messages → bubbles, `delivery`, `unread`), and listen for the events above to call store actions.
  `packages/lit/src/templates/chat-widget-layout/chat-widget.stories.ts` is a working example of
  that wiring.
- **Feature flags stay in the app.** Show the call, video or end-chat buttons by rendering them in the
  header's `actions` slot or not; show the composer's tools with `attachments` / `emoji`.
- **Copy and language.** Every visible and spoken string is a prop (`label`, `*-label`, `heading`,
  `message`, `placeholder`) or a slot.
- **Focus.** The confirm dialog and the image cropper are native modal dialogs (focus trap,
  Escape). The product no longer needs its own cross-shadow-root focus trap.
- **Registering.** `import '@ds/lit/define'` registers every tag; inside your own shadow roots,
  scope the ones you use with `ScopedElementsMixin`.
