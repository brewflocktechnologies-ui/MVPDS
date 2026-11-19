# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A multi-tenant design-system platform (spec: `BUILD-MVP.md`, `ARCHITECTURE.md`, `ACCEPTANCE-TESTS.md`, `HUMAN-VALIDATION.md`; plan and decisions: `docs/proposals/001-lit-and-shadcn-component-libraries.md`, `DECISIONS.md`, `ROADMAP.md`). One **canonical semantic token layer** is compiled into complete **design systems** (presets Default / Material 3 / Fluent 2, fixture tenants, and bring-your-own tenant systems), each in light and dark, selected at runtime without reload. Two component runtimes consume it: `@ds/react` (shadcn on Base UI, Tailwind 4) and `@ds/lit` (Lit 3 web components for embeds). Phases 0a, 0b, 1, 2a and 2b are merged; Phase 3 (AT-13 parity, real JWT auth) and Phase 4 (Studio) are in progress.

pnpm + Turbo monorepo, React 19, Next 16, Vite 6, Vitest 3 (+ browser mode), Playwright, Storybook 8.6, Style Dictionary 5, Tailwind 4, Lit 3.3. Windows dev environment.

## Commands

```powershell
pnpm dev                 # tokens build, then the lab (Vite) on :5173 (apps/lab)
pnpm dashboard           # tokens build, then the Next dashboard (next dev) on :3000
pnpm embed:fixture       # tokens + @ds/embed build, then host pages on :5174 and "our origin" CDN on :5175
pnpm storybook           # tokens build + Storybook on :6006 (apps/storybook; stories live in packages/react)
pnpm test                # turbo: every Vitest suite (builds first); @ds/embed also runs size-limit
pnpm typecheck           # turbo: tsc everywhere (also runs every `build`, incl. `next build`)
pnpm tokens              # regenerate packages/tokens/dist (run after any token source edit)
pnpm playwright          # tokens build + apps/lab e2e; rewrites apps/lab/screenshots/*.png
pnpm dashboard:e2e       # tokens build + dashboard e2e (next build + next start on :3100)
pnpm embed:e2e           # tokens + embed build + embed-fixture e2e (AT-14, AT-15, keyboard, axe)
pnpm playwright:install  # one-time Chromium download (also used by Vitest browser mode)
```

Single package / single test:

```powershell
pnpm --filter @ds/tokens test
pnpm --filter @ds/token-compiler exec vitest run test/compile.test.ts
pnpm --filter @ds/token-compiler exec vitest run -t "200 random seeds"
pnpm --filter @ds/conformance exec vitest run test/tailwind.test.ts
pnpm --filter @ds/engine exec vitest run -t "system mode"
pnpm --filter @ds/engine exec vitest run --project browser
pnpm --filter @ds/react exec vitest run src/components/ui/button.test.tsx
pnpm --filter @ds/lit exec vitest run test/scoped-polyfill.browser.test.ts   # browser mode (Chromium)
pnpm --filter @ds/embed exec vitest run test/protocol.test.ts
pnpm --filter @ds/embed size                                                 # needs `pnpm --filter @ds/embed build` first
pnpm --filter dashboard exec vitest run test/published.test.ts
pnpm --filter lab exec playwright test -g "dark screenshots"
pnpm --filter dashboard exec playwright test -g "spoofed headers"
pnpm --filter embed-fixture exec playwright test -g "AT-15"
```

`@ds/tokens/src/index.ts` imports `dist/systems.json`, so **any test, typecheck or dev run fails until `pnpm tokens` has run** (turbo tasks and the root scripts do this; direct `pnpm --filter` / `exec` calls do not). The embed-fixture e2e also needs `pnpm --filter @ds/embed build`. `dist/`, `.next/` and `test-results/` are gitignored.

## Architecture (data flow)

```
packages/tokens/sources/<preset>/{base,light,dark}.tokens.json   vendor vocabulary, DTCG
  → src/adapters/<preset>.ts   the ONLY code that knows md.sys.* / colorBrand* names
packages/tokens/tenants/<tenant>/{light,dark}.tokens.json        partial canonical overrides (fixtures)
  → src/compile.ts (@ds/tokens/compile): layers authored > generated > base(extends preset) > derived,
    assembleSystem (origins, generators, contrast summary) → artifactsFor (Style Dictionary, in memory)
  → scripts/build.ts publishes each system through the DesignSystemStore:
    dist/ds/<id>/<version>/{tokens.css,tokens.json,manifest.json} + dist/ds/<id>/current.json
    dist/css/all.css (every system) · dist/systems.json (catalog → `builtInSystems`)
packages/token-compiler  BYODS: importers (DTCG 2025.10 + resolver, shadcn CSS, preset, seed) → sanitizer
                         → HCT generator (seed, cross-mode, brand states) → @ds/tokens/compile → contrast gate
                         → publish(store, …). Same compile code as the static build: presets are byte-equal.
packages/engine      core (no React) · /react DesignSystemProvider, ColorModeProvider · /next server helpers
                     (mode cookie, documentAttributes, systemModeScript) · /embed shadow-root theming · /init-script
packages/react       @ds/react: Button / Input / Card (shadcn shape on Base UI, Tailwind 4).
                     styles.css = Tailwind with a token-only `@theme inline`; bridge.css = shadcn vars/utilities → --ds-*
packages/lit         @ds/lit: ds-button, ds-icon-button, ds-input, ds-textarea, ds-card, ds-avatar + chat components;
                     ScopedElementsMixin (per-component registries, polyfill fallback); /define registers globally
packages/embed       @ds/embed: loader.js (classic IIFE, ~1 kB gz) → launcher chunk (<ds-chat-widget-v1>, shadow DOM)
                     → panel.html iframe on our origin; typed, origin-checked postMessage protocol (/protocol)
packages/conformance registry-driven architecture, Tailwind, Lit and contract tests (src/libraries.ts)
apps/lab             internal Vite lab: Dashboard, Settings, Token Inspector (uses @ds/react)
apps/dashboard       Next 16 app: tenant from Host, SSR first paint, /ds local CDN route, mode cookie
apps/embed-fixture   clean/hostile host pages (:5174) + our origin (:5175, cdn-server.ts) for AT-14/15
apps/storybook       Storybook host for packages/react stories
```

- **Canonical contract**: `packages/tokens/src/canonical.ts` lists every token (name, domain, type, Fluent 2 `seed`, `since`) and `canonicalVersion` (1.1.0, 79 tokens). Name → CSS var: dots to dashes with a `ds` prefix (`color.brand.background` → `--ds-color-brand-background`, `cssVarName`). Every token is **derivable** (`derive.ts`) or a **root** token; tokens added after 1.0.0 must be derivable (tested). Adding a root token means giving it a value in every preset source.
- **Design systems** (`src/system.ts`): `{ manifest, tokens: { light, dark } }`. The manifest has `origins` per mode (`authored | generated | base | derived`) and the optional `generators` (provenance of generated tokens) and `contrast` (per-mode summary) fields. Runtime selection is `data-ds-system` + `data-ds-mode`. Ids are lowercase/digits/dashes; `--` separates tenant and preset in fixture ids (`acme--fluent2`). Store: `@ds/tokens/store` (immutable versions + `current.json`).
- **Adapters**: `material3.ts` maps explicitly and composites M3 state layers with `mixHex`; `fluent2.ts` maps by each token's `seed` plus `overrides`; `identity.ts` serves Default. Register presets in `src/adapters/index.ts` (`themeSources`) and `presetList` in `src/index.ts`.
- **Modes**: `base` (type, spacing, radius, shape) is deep-merged with `light`/`dark` (colour + shadow) via `mergeDtcg`. Dark may differ from light only in `color.*` / `shadow.*` (tested).
- **Token compiler** (`@ds/token-compiler`, Node only): `compileDesignSystem(input, { presets })` for tenant input; `publish(store, input, options)` compiles and gates itself, then writes the version and moves `current` (throws `PublishBlockedError`); `compileBuiltIn` is for repo-owned sources only (built-in privileges, byte-identical to `dist/ds`). Input: `{ id, label, version, extends?, source, mapping?, pins?, generate? }`. The report has `errors`, `warnings`, `unmapped`, `contrast`, `suggestions`, `fix` (joint plan) and `provenance`. Input limits (512 KB, 2,000 tokens, depth 32, alias caps) apply before importing; importers never throw.
- **Engine runtime**: `DesignSystemProvider` (`@ds/engine/react`) takes `system` + `mode` (`light | dark | system`) and a `systems` catalog. `scope="document"` sets attributes on `<html>` and relies on tokens.css; `scope="local"` wraps a `.ds-root` div with inline tokens (Storybook, previews). The lab persists `{system, mode}` under `storageKey` `'mvpds'` and maps theme/tenant pickers to ids in `apps/lab/src/selection.ts`.
- **Dashboard**: tenant comes from the `Host` header only (`src/tenants.ts`: `localhost` → `default`, `acme.localhost` → `acme--fluent2`, `globex.localhost` → `globex--material3`; unknown → default). The root layout is dynamic: it renders `data-ds-system`/`data-ds-mode`, links `/ds/<id>/<version>/tokens.css` and inlines `systemModeScript()`. Mode lives in the `ds-mode` cookie (`ColorModeProvider`). `src/server/published.ts` resolves `current.json` with a TTL cache, last-known-good, then the default system. `src/app/ds/[...path]/route.ts` serves the store (`DS_STORE_ROOT` overrides the built-in `dist/ds`).
- **Embeds**: tokens and inherited-property resets go on an inner `.ds-root` inside the shadow root, never `:host`. The loader reads `data-system`, `data-mode`, `data-dir`, fetches `ds/<id>/current.json` then `tokens.json`, loads the polyfill chunk only if needed, and mounts `<ds-chat-widget-v1>` (the only global tag). Auth is a stub (`window.dsChat.getToken`); real JWTs are Phase 3.
- **No-flash boot (lab)**: `apps/lab/vite.config.ts` inlines `colorModeInitScript('mvpds', …, knownIds)` into `<head>`; `main.tsx` imports `@ds/tokens/css/all.css`, then `@ds/react/styles.css`.
- Workspace packages export TypeScript source (`exports` → `./src/*.ts`). Real build steps: `@ds/tokens` (dist), `@ds/embed` (two Vite builds), `@ds/lit` (`cem analyze`), apps.

## Rules enforced by tests (don't break these)

`packages/conformance` iterates `componentLibraries` (`src/libraries.ts`: `react` → `packages/react/src`, `lit` → `packages/lit/src`):
- **Single implementation** (AT-1–3): exactly one `Button`, `Input`, `Card` **per runtime library** (Lit: `DsButton`, `DsInput`, `DsCard`), none in `apps/*`.
- **Colours** (AT-10): no hex / `rgb()` / `hsl()` / `oklch()` / named colours in library sources or `apps/*/src` (CSS, TS inline styles, Lit `css` templates). Even `'#fade'` in TSX trips it. Only `var(--ds-…)`, `transparent`, `currentColor`, `inherit`.
- **Tokens only** (AT-11–12): no Material/Fluent vocabulary; every `--ds-*` exists in `canonical.ts`; no non-canonical custom properties or px/rem literals in component styles; component styles cover their contract tokens (`src/contract.ts`).
- **Tailwind** (`test/tailwind.test.ts`): every class in `cn`/`cva`/`className` of the library and Tailwind apps must compile (a typo like `bg-brnd` fails); no arbitrary values (`h-[13px]`), opacity modifiers (`bg-brand/50`) or palette classes (`bg-red-500`); `styles.css` resets defaults (`--*: initial`) and defines only `var(--ds-…)` values, plus allow-listed layout `--breakpoint-*` and `--container-*`; `dark:` follows `data-ds-mode`; `bridge.css` maps every shadcn variable and utility to exactly one canonical token.
- **Logical properties**: no physical left/right in library CSS, app CSS, Lit templates, or in what classes compile to (RTL).
- **No Radix** anywhere: Base UI only.
- **Lit** (`test/lit.test.ts`): `css` templates use logical properties and no px/rem; no inline styles in templates.
- **App CSS**: `@theme`, `@utility` and `@apply` in app stylesheets may use token values only; inline styles in apps hardcode no lengths (px strings or bare numbers).

**Contrast gate** (`packages/tokens/src/contrast.ts`): `contrastPairs` (16 text/UI pairs, 4.5:1 text, 3:1 strokes and focus) must pass for every built-in system × mode (`test/pipeline.test.ts`) and for every compiled tenant system (the publish gate). Fluent 2 dark danger text on card (4.16:1) is the only `vendorContrastExceptions` entry. **`VendorTrust`** decides who may claim it, supplied by trusted code, never read from a manifest: `{ kind: 'preset' }` for the preset itself (static build, `compileBuiltIn`), `{ kind: 'extends' }` for systems extending it, where an exception covers a pair only while both tokens have origin `base`. Tenant input gets `extends` trust or none; preset ids and ids containing `--` are reserved for built-ins; only `default` paints `:root` (`builtInPrivileges`). Prefer fixing source values over adding exceptions.

Playwright `data-testid` hooks: lab (`apps/lab/e2e/theming.spec.ts`) uses `theme-option-*`, `tenant-option-*`, `mode-option-*`, `settings-*`, `primary-action`, `token-row-*`, `token-value-*`, `contrast-row-*`; dashboard uses `tenant-name`, `primary-action`, `mode-option-*`. Keep them stable.

## Gotchas

- **Lit decorators**: `@ds/lit` uses standard TC39 decorators on `accessor` fields. Vite/esbuild's default `esnext` target assumes native decorators, which no browser ships, so any Vite or Vitest config that compiles Lit sources needs `esbuild: { target: 'es2022' }` (see `packages/lit/vitest.config.ts`, `packages/embed/vite.config.ts`).
- **Scoped registries**: in Lit templates never hard-code an internal tag. Use `this.scopedTag('ds-icon-button')` with `html` from `lit/static-html.js`; under the polyfill internal tags get unique aliases (`ds-icon-button-scoped-N`).
- **Lit `ds-card`** uses `heading` / `subheading`, not `title` / `subtitle` (`title` is the global tooltip attribute).
- **`pnpm typecheck` runs builds**: turbo's `typecheck` depends on `build`, so it runs `next build` for the dashboard, both embed builds, `cem analyze` and the lab's Vite build. Slow, and a build failure shows up as a typecheck failure. The dashboard's own typecheck is `next typegen && tsc`.
- **Dashboard e2e port**: `playwright.config.ts` builds and starts a production server on **3100** (`reuseExistingServer: false`), so it never attaches to `pnpm dashboard` on 3000. Free 3100 first.
- **Lab screenshots**: `pnpm playwright` rewrites `apps/lab/screenshots/*.png`, and re-runs often differ by anti-aliasing noise only. Look at the diff; revert with `git checkout -- apps/lab/screenshots` when nothing visible changed.
- **MCU 0.4.0**: `@material/material-color-utilities` ships ESM with extensionless relative imports that Node's ESM resolver rejects. `packages/token-compiler/vitest.config.ts` sets `test.server.deps.inline` for it; tsx and bundlers cope. Keep that when touching the config.
- **Vite configs** load in plain Node: don't import `@ds/tokens` there (its JSON import needs an import attribute); resolve `@ds/tokens/systems.json` via `createRequire().resolve` as `apps/lab/vite.config.ts` and `apps/dashboard/next.config.ts` do.
- **Windows PowerShell 5.1**: `Set-Content -Encoding utf8` and `Out-File` write a BOM that breaks `JSON.parse` of token files and pollutes commit messages; edit token files with the Edit tool, and write commit messages to a BOM-free file (Write tool) for `git commit -F <file>`.
- Component and engine Vitest suites don't enable globals, so call RTL `cleanup()` in `afterEach` when a file renders more than once.
- In lab dev, `all.css` is injected by JS, so tokens are complete only after the bundle runs; the init script still sets the attributes pre-paint.
- `packages/components` is retired (Phase 2a); a leftover local folder holding only `node_modules`/`.turbo` is not a workspace package.
- `.claude/launch.json` defines `lab` (5173), `storybook` (6006), `dashboard` (3000) and `embed-fixture` (5174) preview servers.
