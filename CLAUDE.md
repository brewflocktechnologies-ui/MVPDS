# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A multi-tenant design-system platform MVP (spec: `BUILD-MVP.md`, `ARCHITECTURE.md`, `ACCEPTANCE-TESTS.md`, `HUMAN-VALIDATION.md`). One **canonical semantic token layer** renders the same app as Default, Material 3 or Fluent 2, for any tenant (platform / acme / globex), in light, dark or system mode, all switched at runtime without reload. pnpm + Turbo monorepo, React 18, Vite 6, Vitest 3, Playwright, Storybook 8.6, Style Dictionary 4. Windows dev environment.

## Commands

```powershell
pnpm dev                 # turbo: builds @ds/tokens, then Vite on :5173 (apps/web)
pnpm test                # turbo: all Vitest suites (builds tokens first)
pnpm typecheck           # tsc in every package
pnpm tokens              # regenerate packages/tokens/dist + build (run after any token source edit)
pnpm playwright          # tokens build + apps/web e2e (Chromium); writes apps/web/screenshots/*.png
pnpm playwright:install  # one-time Chromium download
pnpm storybook           # tokens build + Storybook on :6006 (lives in packages/components)
```

Single package / single test:

```powershell
pnpm --filter @ds/tokens test
pnpm --filter @ds/components exec vitest run test/architecture.test.ts
pnpm --filter @ds/engine exec vitest run -t "system mode"
pnpm --filter web exec playwright test -g "dark screenshots"
```

`@ds/tokens/src/index.ts` imports JSON from `dist/`, so **any test, typecheck or dev run fails until `pnpm tokens` has run** (turbo tasks do this automatically; direct `pnpm --filter` / `exec` calls do not). `dist/` and `build/` are gitignored.

## Architecture (data flow)

```
packages/tokens/sources/<theme>/{base,light,dark}.tokens.json   vendor vocabulary, DTCG
  → src/adapters/<theme>.ts        the ONLY code that knows md.sys.* / colorBrand* names
  → canonical map (validated)      must contain exactly every name in src/canonical.ts
  → scripts/build.ts → Style Dictionary
  → dist/json/themes/<theme>.<mode>.json, dist/json/tenants/<tenant>.<mode>.json, dist/css/*.css (+ all.css)
packages/engine     resolveTokens(theme, tenant, mode) = theme[mode] ⊕ tenant[mode]; DesignSystemProvider writes --ds-* vars
packages/components Button / Input / Card, styled only with var(--ds-…)
apps/web            Dashboard, Settings, Token Inspector
```

- **Canonical contract**: `packages/tokens/src/canonical.ts` lists every token (name, domain, type, Fluent 2 `seed`). Name → CSS var is dots to dashes with a `ds` prefix (`color.brand.background` → `--ds-color-brand-background`, via `cssVarName`). Adding a token means adding it here **and** giving it a value in every adapter/source, or the build throws (`assertCompleteCanonical`).
- **Adapters**: `material3.ts` maps explicitly and composites M3 state layers into solid colours with `mixHex`. `fluent2.ts` maps by each token's `seed` (looked up by leaf name) plus a small `overrides` table. `identity.ts` serves Default, which is authored directly in canonical names. Register new design systems in `src/adapters/index.ts` and `themeList` in `src/index.ts`.
- **Modes**: the build deep-merges `base` (type, spacing, radius, shape) with `light`/`dark` (colour + shadow) via `mergeDtcg`, then runs the adapter once per mode. Tests enforce that dark differs from light only in `color.*` / `shadow.*`.
- **Tenants**: `tenants/<id>/{light,dark}.tokens.json` are partial canonical overrides (brand, `foreground.on-brand`, focus). `platform` is intentionally empty.
- **Engine runtime**: `DesignSystemProvider` with `scope="document"` (app, applies to `<html>`) or `scope="local"` (Storybook, wraps a `.ds-root` div). It sets `data-ds-theme`, `data-ds-tenant`, `data-ds-mode` and `style.colorScheme`, and persists `{theme, tenant, mode}` under `storageKey` (`'mvpds'` in the app). Mode preference `system` follows `prefers-color-scheme` live.
- **No-flash boot**: `apps/web/vite.config.ts` inlines `colorModeInitScript('mvpds')` (from `@ds/engine/init-script`, which must stay dependency-free) into `<head>`, and `main.tsx` imports `@ds/tokens/css/all.css` first so the first paint has the correct tokens.
- Workspace packages export TypeScript source directly (`exports` → `./src/*.ts`); only `@ds/tokens` has a real build step.

## Rules enforced by tests (don't break these)

`packages/components/test/architecture.test.ts` scans source files and implements ACCEPTANCE-TESTS 1–3 and 10–12:
- Exactly one definition each of `Button`, `Input`, `Card` across `packages/*/src` and `apps/*/src`. The app must compose these, never re-implement them.
- No hex / `rgb()` / `hsl()` / `oklch()` / named colours in `packages/components/src` **or** `apps/web/src` (CSS and TS inline styles). Even strings like `'#fade'` in TSX trip the detector. Only `var(--ds-…)` plus `transparent`, `currentColor`, `inherit`.
- No Material/Fluent vocabulary in component sources; every `--ds-*` used must exist in `canonical.ts`; component CSS has no px/rem literals and no non-`--ds-` custom properties.

`packages/tokens/test/pipeline.test.ts` checks WCAG AA (`contrastPairs` in `src/contrast.ts`) for all 18 theme × mode × tenant combinations. Fluent 2 dark danger text (4.16:1) is a documented vendor exception in `vendorExceptions`. Prefer fixing source values over adding exceptions.

Playwright (`apps/web/e2e/theming.spec.ts`) relies on `data-testid` hooks: `theme-option-*`, `tenant-option-*`, `mode-option-*`, `settings-*`, `primary-action`, `token-row-*`, `token-value-*`, `contrast-row-*`. Keep them stable.

## Gotchas

- Windows PowerShell 5.1: `Set-Content -Encoding utf8` writes a BOM that breaks `JSON.parse` of token files; edit them with the Edit tool instead. Pass multi-line git commit messages with `git commit -F <file>`, because inline here-strings containing double quotes get split into separate arguments.
- Component and engine Vitest suites don't enable globals, so call RTL `cleanup()` in `afterEach` when a file renders more than once.
- `.claude/launch.json` defines `web` (5173) and `storybook` (6006) preview servers.
