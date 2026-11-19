# Host Content Security Policy for the chat embed

What a host page's CSP must allow for the chat embed (`<ds-chat-widget-v1>`), from proposal 001 §3.3. It is derived from the code in `packages/embed` and `apps/embed-fixture/cdn-server.ts`, and verified in a browser (see [Verification](#verification)).

In the examples, `https://cdn.example.com` is **our origin**: the one that serves `/embed/v1/` and `/ds/`. Today the loader, the chunks, the panel and the design-system files all come from that one origin (`cdnBase` in `packages/embed/src/config.ts` derives everything from the loader's own URL).

## The snippet

```html
<script src="https://cdn.example.com/embed/v1/loader.js"
        data-system="acme--fluent2" data-mode="system" async></script>
```

## Directives

| Directive | Value | Why (code) |
|---|---|---|
| `script-src` | `https://cdn.example.com` | The loader is a classic `<script src>` (`embed/v1/loader.js`). It then `import()`s the launcher chunk from `embed/v1/assets/` (`__DS_LAUNCHER_CHUNK__` in `loader.ts`), which imports the shared chunk. Nothing is inline and nothing uses `eval`. |
| `connect-src` | `https://cdn.example.com` | The loader `fetch`es `ds/<system>/current.json` and then `ds/<system>/<version>/tokens.json` (`pointerUrl`, `tokensUrl`), with `credentials: 'omit'`. |
| `frame-src` | `https://cdn.example.com` | The conversation panel is an `<iframe>` of `embed/v1/panel.html` on our origin (`panelUrl`, created on first open in `widget.ts`). If `frame-src` is absent, `child-src` and then `default-src` apply. |
| `style-src` | nothing extra; **no `'unsafe-inline'`** | The widget's styles are constructable stylesheets: Lit's `static styles` and the token sheet from `applyEmbedTokens` (`@ds/engine/embed`) are adopted into the shadow root with `adoptedStyleSheets`. CSP's `style-src` governs `<style>` elements, `style` attributes and stylesheet URLs, not constructed sheets. The widget sets no inline `style` attributes either (the panel size is a `data-size` attribute). |
| `img-src` | nothing extra | The launcher's icons are inline SVG elements. Avatars and other images render inside the panel, under the panel's own CSP. |
| `font-src` | `https://cdn.example.com`, **when the design system ships web fonts** | Planned (§3.4, Phase 4): uploaded fonts are served from our CDN and their `@font-face` rules are injected into the host's light DOM. Today's systems use system font stacks, so nothing is fetched. |

Chat traffic, uploads and the session API run **inside the panel**, so they fall under the panel's CSP, which our origin sends (below), not the host's. If the host implements `window.dsChat.getToken()` by calling its own backend, that request is the host's own: `connect-src 'self'` (or its API origin) covers it.

### Older browsers (`<style>` fallback)

Below Safari 16.4 there are no constructable stylesheets. Lit and `applyEmbedTokens` then fall back to `<style>` elements in the shadow root, and a strict `style-src` blocks those. Those browsers are below the embed's support floor (§10.1: Safari/iOS ≥ 16.4), so the policy above doesn't allow for them. A host that must support them would need `style-src 'unsafe-inline'`; nonces don't help, because the token fallback element carries none.

## Policy snippets

Allow-list (host-source) policy:

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' https://cdn.example.com;
  connect-src 'self' https://cdn.example.com;
  frame-src https://cdn.example.com;
  style-src 'self';
  img-src 'self';
  object-src 'none';
  base-uri 'none'
```

Nonce-based policy with `'strict-dynamic'`: put the page's nonce on the loader tag. `'strict-dynamic'` then trusts the chunks the loader imports, so `script-src` needs no origin:

```html
<script nonce="{{per-response nonce}}" src="https://cdn.example.com/embed/v1/loader.js"
        data-system="acme--fluent2" async></script>
```

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'nonce-{{per-response nonce}}' 'strict-dynamic';
  connect-src 'self' https://cdn.example.com;
  frame-src https://cdn.example.com;
  style-src 'self';
  object-src 'none';
  base-uri 'none'
```

Merge these sources into the host's existing policy; only the entries for `https://cdn.example.com` come from the embed.

## What our origin sends

The host doesn't configure this; it is listed so the two sides can be read together. The panel (`/embed/v1/panel.html`) is served with (`panelCsp` in `apps/embed-fixture/cdn-server.ts`):

```http
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors <the tenant's allowed host origins>
```

`frame-ancestors` is built from the tenant's origin allow-list, so a host that isn't on the list can't frame the panel. Everything under `/embed/` and `/ds/` is served with `Access-Control-Allow-Origin: *` (the loader fetches JSON and imports modules across origins) and `X-Content-Type-Options: nosniff`.

## Verification

Checked in Chromium (the desktop app's browser) on 2026-11-20, against `pnpm --filter @ds/embed build` from main `5598d5d`:
- `createCdnServer` from `apps/embed-fixture/cdn-server.ts` served our origin on `http://localhost:4331`, with `frameAncestors: ['http://localhost:4330']`.
- A host page on `http://localhost:4330` sent the allow-list policy above, with `http://localhost:4331` in place of `https://cdn.example.com`, and recorded every `securitypolicyviolation` event.
- With the loader for `acme--fluent2`, the widget mounted with 2 adopted stylesheets and 0 `<style>` elements in its shadow root. After clicking the launcher, the panel iframe loaded and showed the conversation. **0 CSP violations.**
- The same page under the nonce + `'strict-dynamic'` policy also mounted, opened the panel, and reported **0 violations**.

The embed fixture's own e2e suite (`apps/embed-fixture/e2e/embed.spec.ts`) checks the panel's CSP header and that the panel runs without violations. It does not yet run a host page under a strict CSP. A test along the lines above would belong there (owned by the embed work).
