# Canonical Design System Platform

One canonical semantic layer is compiled into complete **design systems**: the presets **Default**, **Material 3** and **Fluent 2**, and tenant systems layered over them. Each comes in light and dark, and any of them can be switched at runtime without a reload. Spec: [BUILD-MVP.md](BUILD-MVP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ACCEPTANCE-TESTS.md](ACCEPTANCE-TESTS.md). Plan and decisions: [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md), [DECISIONS.md](DECISIONS.md), [ROADMAP.md](ROADMAP.md).

## Quick start

```powershell
pnpm install
pnpm playwright:install   # once: downloads Chromium (e2e + Vitest browser mode)
pnpm dev                  # lab on http://localhost:5173
pnpm test                 # unit, browser, contract and architecture tests (all packages)
pnpm playwright           # e2e regression + screenshots → apps/lab/screenshots/
pnpm storybook            # http://localhost:6006
```

Step-by-step local run and human verification: [localrunandverify.md](localrunandverify.md).

## Layers

| Layer | Where | What |
|---|---|---|
| External theme | `packages/tokens/sources/<preset>/*.tokens.json` | DTCG in each vendor's own vocabulary (`md.sys.color.primary`, `colorBrandBackground`, …) |
| Adapter | `packages/tokens/src/adapters/` | `material3.ts`, `fluent2.ts`, `identity.ts`: the **only** code that knows vendor names |
| Canonical contract | `packages/tokens/src/canonical.ts`, `derive.ts` | 79 tokens across 11 domains (`canonicalVersion` 1.1.0), Fluent 2 vocabulary as seed; each token is derivable or a root token |
| Design systems | `packages/tokens/src/system.ts`, `scripts/build.ts` | Complete token set per mode, published as `tokens.css` / `tokens.json` / `manifest.json` per version through a `DesignSystemStore` (`dist/ds/<id>/<version>/`) |
| Token engine | `packages/engine` | `core` (framework-free), `/react` provider, `/next` server helpers, `/embed` shadow-root theming, `/init-script` |
| Component runtime | `packages/components` | One React `Button`, `Input`, `Card`; styled only with `var(--ds-…)` |
| Conformance | `packages/conformance` | Registry-driven architecture rules and component contract, per runtime library |
| Apps | `apps/lab`, `apps/storybook` | Internal lab (Dashboard, Settings, Token Inspector) and Storybook |

## Design systems, tenants and modes

- **Presets** are compiled from vendor sources. **Fixture tenants** (`packages/tokens/tenants/`) are partial canonical overrides (brand and focus colours) compiled over every preset into `<tenant>--<preset>` systems, for example `acme--fluent2`. `platform` over a preset is the preset itself.
- **Runtime selection** is one attribute pair on `<html>` (or any element): `data-ds-system` + `data-ds-mode`. `DesignSystemProvider` accepts `system` and `mode: 'light' | 'dark' | 'system'` (default `system`, which tracks `prefers-color-scheme` live) and sets `color-scheme` too.
- **No flash:** `colorModeInitScript()` is inlined in `<head>` and sets the attributes before first paint. `@ds/tokens/css/all.css` holds every built-in system's tokens.
- **Provenance:** each token records whether it was `authored`, `derived` (from a derive rule) or taken from the `base` preset. The Token Inspector shows this.
- **Contrast guard:** `packages/tokens/test` checks WCAG AA for the text and UI pairs the components render, across every system × mode. One documented vendor shortfall: Fluent 2's official dark danger text on `colorNeutralBackground1` is 4.16:1.

## Adding a preset

Add `sources/<name>/{base,light,dark}.tokens.json`, write `src/adapters/<name>.ts` mapping it to every root canonical token (derivable tokens are filled automatically), and register it in `src/adapters/index.ts` and `presetList` in `src/index.ts`. Components don't change.
