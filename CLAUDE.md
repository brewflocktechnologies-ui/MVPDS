# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A multi-tenant design-system platform (spec: `BUILD-MVP.md`, `ARCHITECTURE.md`, `ACCEPTANCE-TESTS.md`, `HUMAN-VALIDATION.md`; roadmap and decisions: `docs/proposals/001-lit-and-shadcn-component-libraries.md`, `DECISIONS.md`). One **canonical semantic token layer** is compiled into complete **design systems** (presets Default / Material 3 / Fluent 2, plus tenant systems), each in light and dark, selected at runtime without reload. pnpm + Turbo monorepo, React 19, Vite 6, Vitest 3 (+ browser mode), Playwright, Storybook 8.6, Style Dictionary 5. Windows dev environment.

## Commands

```powershell
pnpm dev                 # turbo: builds @ds/tokens, then the lab (Vite) on :5173 (apps/lab)
pnpm test                # turbo: all Vitest suites (builds tokens first)
pnpm typecheck           # tsc in every package
pnpm tokens              # regenerate packages/tokens/dist (run after any token source edit)
pnpm playwright          # tokens build + apps/lab e2e (Chromium); writes apps/lab/screenshots/*.png
pnpm playwright:install  # one-time Chromium download (also used by Vitest browser mode)
pnpm storybook           # tokens build + Storybook on :6006 (apps/storybook; stories live in packages/components)
```

Single package / single test:

```powershell
pnpm --filter @ds/tokens test
pnpm --filter @ds/conformance test
pnpm --filter @ds/engine exec vitest run -t "system mode"
pnpm --filter @ds/engine exec vitest run --project browser
pnpm --filter lab exec playwright test -g "dark screenshots"
```

`@ds/tokens/src/index.ts` imports `dist/systems.json`, so **any test, typecheck or dev run fails until `pnpm tokens` has run** (turbo tasks do this automatically; direct `pnpm --filter` / `exec` calls do not). `dist/` is gitignored.

## Architecture (data flow)

```
packages/tokens/sources/<preset>/{base,light,dark}.tokens.json   vendor vocabulary, DTCG
  → src/adapters/<preset>.ts   the ONLY code that knows md.sys.* / colorBrand* names (…Map = partial, …Adapter = complete)
  → derive rules (src/derive.ts) fill derivable gaps → complete canonical set per mode
packages/tokens/tenants/<tenant>/{light,dark}.tokens.json        partial canonical overrides (fixtures)
  → compiled over every preset → design system `<tenant>--<preset>` (platform = the preset itself)
  → scripts/build.ts publishes each system via the DesignSystemStore (Style Dictionary formats CSS in memory):
    dist/ds/<id>/<version>/{tokens.css,tokens.json,manifest.json} + dist/ds/<id>/current.json
    dist/css/all.css (every system) · dist/systems.json (catalog → `builtInSystems`)
packages/engine      core (no React) · /react DesignSystemProvider · /next server helpers · /embed shadow-root theming · /init-script
packages/components  Button / Input / Card (React runtime), styled only with var(--ds-…)
packages/conformance registry-driven architecture tests + component contract
apps/lab             internal lab: Dashboard, Settings, Token Inspector (Vite)
apps/storybook       Storybook host for packages/components stories
```

- **Canonical contract**: `packages/tokens/src/canonical.ts` lists every token (name, domain, type, Fluent 2 `seed`, `since`) and `canonicalVersion` (semver). Name → CSS var is dots to dashes with a `ds` prefix (`color.brand.background` → `--ds-color-brand-background`, via `cssVarName`). Every token is either **derivable** (rule in `derive.ts`) or a **root** token; tokens added after 1.0.0 must be derivable (tested), so older design systems keep compiling. Adding a root token means giving it a value in every preset source.
- **Design systems** (`src/system.ts`): a `DesignSystem` is `{ manifest, tokens: { light, dark } }`, with per-token `origins` (`authored` / `derived` / `base`). Runtime selection is one attribute pair: `data-ds-system` + `data-ds-mode`. Ids are lowercase/digits/dashes (`--` separates tenant and preset in fixture ids). The filesystem store is `@ds/tokens/store` (immutable versions + `current.json` pointer).
- **Adapters**: `material3.ts` maps explicitly and composites M3 state layers with `mixHex`. `fluent2.ts` maps by each token's `seed` (leaf name) plus `overrides`, skipping derivable tokens the source lacks. `identity.ts` serves Default. Register presets in `src/adapters/index.ts` (`themeSources`) and `presetList` in `src/index.ts`.
- **Modes**: the build deep-merges `base` (type, spacing, radius, shape) with `light`/`dark` (colour + shadow) via `mergeDtcg`. Tests enforce that dark differs from light only in `color.*` / `shadow.*`.
- **Engine runtime**: `DesignSystemProvider` (`@ds/engine/react`) takes `system` (id) + `mode` and a `systems` catalog (default `builtInSystems`). `scope="document"` sets attributes on `<html>` and relies on the page's tokens.css (no inline values); `scope="local"` wraps a `.ds-root` div and writes tokens inline (Storybook, previews). It persists `{system, mode}` under `storageKey` (`'mvpds'` in the lab). `system` mode follows `prefers-color-scheme` live. The lab maps its theme/tenant pickers to fixture ids in `apps/lab/src/selection.ts`.
- **Embeds**: `@ds/engine/embed` writes tokens + inherited-property resets on an inner `.ds-root` inside the shadow root, never `:host` (a host rule on the tag beats `:host`; proven in `packages/engine/test/embed.browser.test.ts`).
- **No-flash boot**: `apps/lab/vite.config.ts` inlines `colorModeInitScript('mvpds', …, knownIds)` (dependency-free) into `<head>`; `main.tsx` imports `@ds/tokens/css/all.css` first.
- Workspace packages export TypeScript source directly (`exports` → `./src/*.ts`); only `@ds/tokens` has a real build step.

## Rules enforced by tests (don't break these)

`packages/conformance` scans sources and implements ACCEPTANCE-TESTS 1–3 and 10–12 for every library in its `componentLibraries` registry:
- Exactly one definition each of `Button`, `Input`, `Card` **per runtime library**, none in `apps/*`. Apps compose library components.
- No hex / `rgb()` / `hsl()` / `oklch()` / named colours in library sources **or** `apps/*/src` (CSS and TS inline styles). Even strings like `'#fade'` in TSX trip the detector. Only `var(--ds-…)` plus `transparent`, `currentColor`, `inherit`.
- No Material/Fluent vocabulary in component sources; every `--ds-*` used must exist in `canonical.ts`; component CSS has no px/rem literals and no non-`--ds-` custom properties; component CSS covers its contract tokens.

`packages/tokens/test/pipeline.test.ts` checks WCAG AA (`contrastPairs` in `src/contrast.ts`) for every built-in design system × mode. Fluent 2 dark danger text (4.16:1) is a documented vendor exception in `vendorExceptions`, valid only while the value is the unmodified preset's. Prefer fixing source values over adding exceptions.

Playwright (`apps/lab/e2e/theming.spec.ts`) relies on `data-testid` hooks: `theme-option-*`, `tenant-option-*`, `mode-option-*`, `settings-*`, `primary-action`, `token-row-*`, `token-value-*`, `contrast-row-*`. Keep them stable.

## Gotchas

- Windows PowerShell 5.1: `Set-Content -Encoding utf8` writes a BOM that breaks `JSON.parse` of token files; edit them with the Edit tool instead. Pass multi-line git commit messages with `git commit -F <file>`.
- Vite configs load in plain Node: don't import `@ds/tokens` there (its JSON import needs an import attribute); read `@ds/tokens/systems.json` via `createRequire().resolve` as `apps/lab/vite.config.ts` does.
- Component and engine Vitest suites don't enable globals, so call RTL `cleanup()` in `afterEach` when a file renders more than once.
- In dev, `all.css` is injected by JS, so tokens are complete only after the bundle runs; the init script still sets the attributes pre-paint.
- `.claude/launch.json` defines `lab` (5173) and `storybook` (6006) preview servers.
