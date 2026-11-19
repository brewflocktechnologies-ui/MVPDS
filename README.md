# Canonical Design System Platform

One canonical semantic layer is compiled into complete **design systems**: the presets **Default**, **Material 3** and **Fluent 2**, fixture tenants layered over them, and tenant systems brought in through the token compiler (DTCG, shadcn theme CSS, a preset, or brand basics). Each comes in light and dark, and any of them can be switched at runtime without a reload. Two component runtimes render them: React (shadcn on Base UI, Tailwind 4) for the dashboard, and Lit web components for embeds that must survive hostile host pages.

Spec: [BUILD-MVP.md](BUILD-MVP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ACCEPTANCE-TESTS.md](ACCEPTANCE-TESTS.md). Plan and decisions: [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md), [DECISIONS.md](DECISIONS.md), [ROADMAP.md](ROADMAP.md) (phases 0a–2b done; 3 and 4 in progress).

## Quick start

```powershell
pnpm install
pnpm playwright:install   # once: downloads Chromium (e2e + Vitest browser mode)
pnpm test                 # unit, browser, contract, conformance tests + embed size-limit
pnpm dev                  # lab on http://localhost:5173
pnpm dashboard            # Next dashboard on http://localhost:3000 (also acme.localhost:3000, globex.localhost:3000)
pnpm embed:fixture        # embed host pages on http://localhost:5174/clean.html and /hostile.html
pnpm storybook            # http://localhost:6006
pnpm playwright           # lab e2e + screenshots → apps/lab/screenshots/
pnpm dashboard:e2e        # dashboard e2e (production build on port 3100)
pnpm embed:e2e            # embed e2e: AT-14 hostile host, AT-15 iframe panel, keyboard, axe
```

Step-by-step local run and human verification: [localrunandverify.md](localrunandverify.md).

## Layers

| Layer | Where | What |
|---|---|---|
| External theme | `packages/tokens/sources/<preset>/*.tokens.json` | DTCG in each vendor's own vocabulary (`md.sys.color.primary`, `colorBrandBackground`, …) |
| Adapter | `packages/tokens/src/adapters/` | `material3.ts`, `fluent2.ts`, `identity.ts`: the **only** code that knows vendor names |
| Canonical contract | `packages/tokens/src/canonical.ts`, `derive.ts` | 79 tokens across 11 domains (`canonicalVersion` 1.1.0), Fluent 2 vocabulary as seed; each token is derivable or a root token |
| Design systems | `packages/tokens/src/{system,compile,contrast}.ts`, `scripts/build.ts` | Complete token set per mode with origins, generator provenance and a contrast summary, published as `tokens.css` / `tokens.json` / `manifest.json` per version through a `DesignSystemStore` (`dist/ds/<id>/<version>/`) |
| Token compiler | `packages/token-compiler` | Bring your own design system: importers, sanitizer, HCT mode generator, WCAG publish gate with suggestions, `publish` to a store |
| Token engine | `packages/engine` | `core` (framework-free), `/react` providers, `/next` server helpers (mode cookie, SSR attributes), `/embed` shadow-root theming, `/init-script` |
| React runtime | `packages/react` | `Button`, `Input`, `Card` in shadcn's shape on Base UI; `styles.css` (Tailwind 4, token-only theme) and `bridge.css` (shadcn names → tokens) |
| Lit runtime | `packages/lit` | `ds-button`, `ds-input`, `ds-card` and chat components; scoped custom element registries with a polyfill fallback |
| Embed | `packages/embed` | ~1 kB classic loader, shadow-DOM launcher, iframe conversation panel on our origin, typed postMessage protocol |
| Conformance | `packages/conformance` | Registry-driven architecture, Tailwind and Lit rules and the component contract, per runtime library |
| Apps | `apps/lab`, `apps/dashboard`, `apps/embed-fixture`, `apps/storybook` | Internal lab (Dashboard, Settings, Token Inspector); Next 16 tenant dashboard; hostile and clean embed host pages; Storybook |

## Packages

| Package | Entry points |
|---|---|
| `@ds/tokens` | `.`, `/canonical`, `/catalog`, `/adapters`, `/compile`, `/store`, `/systems.json`, `/css/*` (e.g. `all.css`), `/ds/*` |
| `@ds/token-compiler` | `.`: `compileDesignSystem`, `publish`, `compileBuiltIn`, `importSource` and the importers, `contrastGate`, `planFixes` |
| `@ds/engine` | `.`, `/react`, `/next`, `/embed`, `/init-script` |
| `@ds/react` | `.`, `/styles.css`, `/bridge.css`, `/lib/*`, `/components/ui/*` |
| `@ds/lit` | `.`, `/define`, `/scoped-registry`, `/polyfill`, `/custom-elements.json` |
| `@ds/embed` | `/protocol`; the build emits `dist/embed/v1/{loader.js,panel.html,assets/*}` |
| `@ds/conformance` | `.`, `/contract`, `/libraries` |

## Design systems, tenants and modes

- **Presets** are compiled from vendor sources. **Fixture tenants** (`packages/tokens/tenants/`) are partial canonical overrides (brand and focus colours) compiled over every preset into `<tenant>--<preset>` systems, for example `acme--fluent2`. `platform` over a preset is the preset itself.
- **Tenant systems** come from `@ds/token-compiler`. Missing values are generated (a whole system from a seed, dark from light or light from dark) or taken from the `extends` preset. Precedence is authored > generated > base > derived. Preset ids and ids containing `--` are reserved for built-ins.
- **Runtime selection** is one attribute pair on `<html>` (or any element): `data-ds-system` + `data-ds-mode`. Mode is `light`, `dark` or `system` (tracks `prefers-color-scheme` live).
- **No flash:** the lab inlines `colorModeInitScript()` in `<head>`; the dashboard renders the attributes and the `tokens.css` link on the server, plus a tiny inline script for `system` mode, and keeps the mode in a `ds-mode` cookie.
- **Provenance:** each token records whether it was `authored`, `generated`, `derived` (from a derive rule) or taken from the `base` preset. The lab's Token Inspector shows this.
- **Contrast gate:** 16 text and UI pairs must meet WCAG AA in every built-in system × mode and in every tenant system before it can be published. One documented vendor shortfall: Fluent 2's official dark danger text on the card surface is 4.16:1. Only the preset itself, or a system still using that preset's unmodified values, may claim it.

## Adding a preset

Add `sources/<name>/{base,light,dark}.tokens.json`, write `src/adapters/<name>.ts` mapping it to every root canonical token (derivable tokens are filled automatically), and register it in `src/adapters/index.ts` and `presetList` in `src/index.ts`. Components don't change.
