# Canonical Design System Platform

One canonical semantic layer is compiled into complete **design systems**: the presets **Default**, **Material 3** and **Fluent 2**, fixture tenants layered over them, and tenant systems brought in through the token compiler (DTCG, shadcn theme CSS, a preset, or brand basics). Each comes in light and dark, and any of them can be switched at runtime without a reload.

Two component runtimes render them, held to one contract by a parity matrix:
- **React** (shadcn on Base UI, Tailwind 4) for the Next dashboard and product teams, also available as a private shadcn registry;
- **Lit** web components for a chat embed that survives hostile host pages.

The dashboard is also the platform: tenants onboard their design system in the **Design System Studio** (templates, a seed wizard, DTCG and shadcn import, mapping, contrast fixes, publish, rollback, fonts), and embed the chat on their own sites with origin-bound, short-lived tokens.

Spec: [BUILD-MVP.md](BUILD-MVP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ACCEPTANCE-TESTS.md](ACCEPTANCE-TESTS.md). Plan and decisions: [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md) (all phases implemented), [DECISIONS.md](DECISIONS.md), [ROADMAP.md](ROADMAP.md) (deferred items).

## Quick start

Windows PowerShell, Node 22 or later, pnpm 10:

```powershell
pnpm install
pnpm playwright:install                                             # once: Chromium (e2e + Vitest browser mode)
pnpm --filter embed-fixture exec playwright install firefox webkit   # once: for the embed e2e
pnpm test                 # 748 unit, browser, contract and conformance tests + embed size-limit
                          # full regression (clean slate → e2e → smoke): docs/regression/CHECKLIST.md, or ask Claude Code to "run regression"
pnpm platform             # everything, in the right order: lab :5173, dashboard :3000, embed fixture :5174, Storybook :6006
pnpm smoke                # with the platform running: 10 live HTTP checks
pnpm clean:slate          # stop every platform server started from this repo
pnpm dev                  # lab on http://localhost:5173
pnpm dashboard            # dashboard + Studio on http://localhost:3000 (acme.localhost:3000, globex.localhost:3000)
pnpm embed:fixture        # embed host pages on http://localhost:5174/clean.html, /hostile.html, /fonts.html, /strict-csp.html
pnpm storybook            # React Storybook on :6006, composing the Lit Storybook on :6007
pnpm playwright           # lab e2e (theming + AT-13 parity) + screenshots → apps/lab/screenshots/
pnpm dashboard:e2e        # dashboard e2e (production build on port 3100)
pnpm embed:e2e            # embed e2e in Chromium, Firefox and WebKit
```

Step-by-step local run, human verification and the production checklist: [localrunandverify.md](localrunandverify.md).

## Layers

| Layer | Where | What |
|---|---|---|
| External theme | `packages/tokens/sources/<preset>/*.tokens.json` | DTCG in each vendor's own vocabulary (`md.sys.color.primary`, `colorBrandBackground`, …) |
| Adapter | `packages/tokens/src/adapters/` | `material3.ts`, `fluent2.ts`, `identity.ts`: the **only** code that knows vendor names |
| Canonical contract | `packages/tokens/src/canonical.ts`, `derive.ts` | 79 tokens across 11 domains (`canonicalVersion` 1.1.0); each token is derivable or a root token |
| Design systems | `packages/tokens/src/{system,compile,contrast}.ts`, `scripts/build.ts` | Complete token set per mode with origins, generator provenance, a contrast summary and web fonts, published as `tokens.css` / `tokens.json` / `manifest.json` per immutable version through a `DesignSystemStore` |
| Token compiler | `packages/token-compiler` | Bring your own design system: importers, sanitizer, HCT mode generator, WCAG publish gate with suggestions, `publish` to a store |
| Token engine | `packages/engine` | `core` (framework-free), `/react` providers, `/next` server helpers, `/embed` shadow-root theming, `/init-script` |
| React runtime | `packages/react` | `Button`, `Input`, `Card` in shadcn's shape on Base UI; token-only Tailwind theme and shadcn bridge; shadcn registry |
| Lit runtime | `packages/lit` | `ds-button`, `ds-input`, `ds-card` and chat components; native scoped registries, with random per-page tag aliases where they are missing |
| Embed | `packages/embed` | ~1 kB classic loader, shadow-DOM launcher, iframe conversation panel on our origin, typed postMessage protocol, panel session, Node serving helpers |
| Embed auth | `packages/embed-auth` | Server only: tenant secrets (hashed), Ed25519 JWTs bound to an allow-listed origin, JWKS and rotation, single-use session exchange, rate limits |
| Conformance | `packages/conformance` | Registry-driven architecture, Tailwind and Lit rules and the component contract, per runtime library |
| Apps | `apps/lab`, `apps/dashboard`, `apps/embed-fixture`, `apps/storybook` | Internal lab with the AT-13 parity page; Next 16 tenant dashboard, Studio and embed platform; hostile, clean, font and strict-CSP embed host pages; Storybook |

## Packages

| Package | Entry points |
|---|---|
| `@ds/tokens` | `.`, `/canonical`, `/catalog`, `/adapters`, `/compile`, `/store`, `/sources/*`, `/systems.json`, `/css/*` (e.g. `all.css`), `/ds/*` |
| `@ds/token-compiler` | `.`: `compileDesignSystem`, `publish`, `compileBuiltIn`, `importSource` and the importers, `contrastGate`, `planFixes` |
| `@ds/engine` | `.`, `/react`, `/next`, `/embed`, `/init-script` |
| `@ds/react` | `.`, `/styles.css`, `/bridge.css`, `/lib/*`, `/components/ui/*`; publishes `dist/` via `publishConfig` |
| `@ds/lit` | `.`, `/define`, `/custom-elements.json`; publishes `dist/` via `publishConfig` |
| `@ds/embed` | `/protocol`, `/origin`, `/session`, `/server` (Node: canonical-path resolver, `panelCsp`, cache headers); the build emits `dist/embed/v1/{loader.js,panel.html,assets/*}` |
| `@ds/embed-auth` | `.`: `createEmbedAuthApi`, `mintEmbedToken`, `verifyEmbedToken`, `createEmbedKeySet`, `generateEmbedSigningKey`, `generateTenantSecret`, `hashTenantSecret`, `forwardedForAddress`, in-memory registry, replay guard, session store and rate limiter |
| `@ds/conformance` | `.`, `/contract`, `/libraries` |

All packages are private. `@ds/react` and `@ds/lit` are publish-ready (`pnpm pack:check`).

## Integration guides

- [docs/integration/embed-csp.md](docs/integration/embed-csp.md): the host Content Security Policy for the chat embed, including fonts, and what our origin sends.
- [docs/integration/shadcn-registry.md](docs/integration/shadcn-registry.md): the private shadcn registry for `@ds/react`.
- [docs/integration/versioning.md](docs/integration/versioning.md): versioning of the libraries, the embed, the protocol, the canonical contract and design systems.

## Design systems, tenants and modes

- **Presets** are compiled from vendor sources. **Fixture tenants** (`packages/tokens/tenants/`) are partial canonical overrides compiled over every preset into `<tenant>--<preset>` systems, for example `acme--fluent2`. `platform` over a preset is the preset itself.
- **Tenant systems** come from `@ds/token-compiler`, usually through the Studio. Missing values are generated (a whole system from a seed, dark from light or light from dark) or taken from the `extends` preset. Precedence is authored > generated > base > derived. Preset ids and ids containing `--` are reserved for built-ins.
- **Runtime selection** is one attribute pair on `<html>` (or any element): `data-ds-system` + `data-ds-mode`. Mode is `light`, `dark` or `system` (tracks `prefers-color-scheme` live).
- **No flash:** the lab inlines `colorModeInitScript()` in `<head>`. The dashboard renders the attributes and the `tokens.css` link on the server, plus a tiny inline script for `system` mode, and keeps the mode in a `ds-mode` cookie.
- **Contrast gate:** 19 text and UI pairs must meet WCAG AA in every built-in system × mode and in every tenant system before it can be published. One documented vendor shortfall: Fluent 2's official dark danger text on the card surface is 4.16:1. Only the preset itself, or a system still using that preset's unmodified values, may claim it.

## Adding a preset

Add `sources/<name>/{base,light,dark}.tokens.json`, write `src/adapters/<name>.ts` mapping it to every root canonical token (derivable tokens are filled automatically), and register it in `src/adapters/index.ts` and `presetList` in `src/index.ts`. Components don't change.
