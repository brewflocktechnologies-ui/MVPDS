# Human Validation

All phases of [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md) are done. This is the short checklist. Detailed steps, expected values, PowerShell commands and troubleshooting are in [localrunandverify.md](localrunandverify.md) (section numbers below point there).

## Start

```powershell
pnpm install
pnpm playwright:install
pnpm --filter embed-fixture exec playwright install firefox webkit
```

## Automated gates (§3)

```powershell
pnpm tokens
pnpm typecheck
pnpm test              # 746 tests + embed size-limit
pnpm playwright        # lab: 139
pnpm dashboard:e2e     # dashboard: 33
pnpm embed:e2e         # embed: 114 passed, 3 skipped (WebKit native registries)
pnpm pack:check
pnpm storybook:build
pnpm registry
```

## Lab (§4): `pnpm dev`, http://localhost:5173

1. Switching theme, tenant and mode restyles Button, Input and Card without a reload. `<html>` shows `data-ds-system` (for example `acme--material3`) and `data-ds-mode`.
2. System mode follows the emulated `prefers-color-scheme` live. A reload restores the choice with no flash.
3. Token Inspector shows 79 tokens with their origins and the contrast checks (Fluent 2 dark danger text at 4.16:1 is the documented exception).
4. **Parity:** React and Lit specimens look identical for every system and mode, and the focus rings match. The **RTL** toggle mirrors both.

## Dashboard (§5): `pnpm dashboard`, http://localhost:3000, http://acme.localhost:3000, http://globex.localhost:3000

1. Each host shows its tenant and brand on first paint. `<html>` carries `data-ds-system` in the page source.
2. Settings → Colour mode: the `ds-mode` cookie is set, and after a reload the server renders the mode.
3. With JavaScript disabled and the cookie set to dark, the page is still dark.
4. `X-Forwarded-Host` doesn't change the tenant.

## Design System Studio (§6): `/studio` on a tenant host

1. The admin host (`localhost:3000`) has the Tenants card. Add a tenant, then open its Studio on its own host.
2. An unknown host or a bare IP gets a 404 on `/studio`.
3. The brand-basics wizard previews React and Lit live in light and dark. Publish, and the tenant's pages render the new brand.
4. Import the sample Figma DTCG export (light and dark), map the unmapped tokens, publish.
5. Import the low-contrast shadcn theme: publish is blocked until **Apply all fixes**.
6. Publish a second version, then roll back with **Make 1.0.0 current**.
7. Upload a WOFF2 font: it needs the licence attestation, stays private until publish, then the pages use `ds-<tenant>-<font>`.

## Embedding a tenant's chat from the dashboard (§7)

1. Publish Acme's own system. The Embed card's snippet switches to `data-system="acme"`.
2. Allow `http://localhost:8080` and issue a secret. It is shown once.
3. Run the host backend example. On http://localhost:8080 the chat opens, authenticated, in Acme's brand.
4. The token endpoint answers 403 for a non-allowed origin and 401 for a wrong secret. The panel has `private, no-store` and the tenant's `frame-ancestors`.
5. Revoke the key: no more tokens, earlier tokens are refused, and the panel shows "Sign-in required".
6. The JWKS has one public Ed25519 key and no private part.

## Embed fixture (§8): `pnpm embed:fixture`, http://localhost:5174

1. The chat launcher looks the same on `clean.html` and `hostile.html`. The panel opens authenticated with the same colours.
2. Keyboard: Tab to the launcher. Enter opens it and focuses the message box. Escape closes it and returns focus.
3. RTL: `clean-rtl.html` and `hostile-rtl.html` put the launcher bottom-left, and both pages still match.
4. `fonts.html` renders the launcher and panel in the tenant's web font.
5. `strict-csp.html` and `strict-csp-nonce.html` run the widget and panel with no CSP violations.
6. `http://127.0.0.1:5174/clean.html` (foreign origin) gets no panel.

## Storybook (§9): `pnpm storybook`

1. React on http://localhost:6006: the toolbar restyles the stories, and the **Web components (@ds/lit)** section is composed in.
2. Lit on http://localhost:6007: the same toolbar, and autodocs from `custom-elements.json`.

## shadcn registry (§10) and token compiler (§13)

1. `pnpm registry`, serve `packages/react/public`, and `npx shadcn@4.23.0 add @ds/button` in a scratch app installs `@ds/base` and the button.
2. The token-compiler snippet prints `passed: true errors: 0`.

## Production (§11)

Before deploying, check the configuration table: `PLATFORM_ORIGIN`, `EMBED_SIGNING_JWK` (+ `_PREVIOUS`), `TRUSTED_PROXY_HOPS` and `DS_STORE_ROOT` set; the Studio and the test flags unset; a single instance.

Known deferred items: [ROADMAP.md](ROADMAP.md#deferred-known-not-done).
