# Canonical Design System — MVP

One canonical semantic layer renders the same SaaS app as **Default**, **Material 3** or **Fluent 2**, for any **tenant**, switched at runtime without reload. Spec: [BUILD-MVP.md](BUILD-MVP.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ACCEPTANCE-TESTS.md](ACCEPTANCE-TESTS.md).

## Quick start

```powershell
pnpm install
pnpm dev            # http://localhost:5173
pnpm test           # unit + architecture tests (all packages)
pnpm playwright:install   # once: downloads Chromium
pnpm playwright     # e2e + screenshots → apps/web/screenshots/
pnpm storybook      # http://localhost:6006
```

## Layers

| Layer | Where | What |
|---|---|---|
| External theme | `packages/tokens/sources/*.tokens.json` | DTCG in each vendor's own vocabulary (`md.sys.color.primary`, `colorBrandBackground`, …) |
| Adapter | `packages/tokens/src/adapters/` | `material3.ts`, `fluent2.ts`, `identity.ts` — the **only** code that knows vendor names; each must emit every canonical token |
| Canonical semantic layer | `packages/tokens/src/canonical.ts` | 76 tokens across 11 domains, Fluent 2 vocabulary as seed |
| Token engine (build) | `packages/tokens/scripts/build.ts` | adapter → `build/canonical/*.tokens.json` (DTCG) → Style Dictionary → `dist/css/*.css`, `dist/json/**` |
| Token engine (runtime) | `packages/engine` | `resolveTokens(theme, tenant)`, `DesignSystemProvider` writes `--ds-*` vars on `<html>` |
| Component runtime | `packages/components` | One `Button`, `Input`, `Card`; styled only with `var(--ds-…)` |
| Application | `apps/web` | Dashboard, Settings, Token Inspector |

Tenants (`packages/tokens/tenants/`) are partial canonical overrides (brand + focus colours) layered over whichever theme is active.

## Adding a design system

Add `sources/<name>.tokens.json`, write `src/adapters/<name>.ts` mapping it to every canonical token, register it in `src/adapters/index.ts` and `themeList` in `src/index.ts`. Components don't change.
