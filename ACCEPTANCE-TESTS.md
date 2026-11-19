# Acceptance Tests

> **Amended by [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md)** (§6, §7.1). AT-1–3 are per runtime; AT-4–9 are restated for the lab; AT-13–17 are new. Each item names the phase that delivers it.

## Status

| AT | Status | Where |
|---|---|---|
| 1–3 | **Implemented** for `react` (`@ds/react`) and `lit` (`@ds/lit`) | `packages/conformance/test/architecture.test.ts` ("single implementation"), registry in `packages/conformance/src/libraries.ts`; contract tokens in `test/contract.test.ts` |
| 4–9 | **Implemented** | `apps/lab/e2e/theming.spec.ts` (screenshots in `apps/lab/screenshots/`) |
| 10–12 | **Implemented** for both runtimes | `packages/conformance/test/architecture.test.ts`, plus `test/tailwind.test.ts` (React/Tailwind) and `test/lit.test.ts` (Lit `css` templates) |
| 13 | Not yet (Phase 3, in progress) | |
| 14 | **Implemented** | `apps/embed-fixture/e2e/embed.spec.ts` ("AT-14", 4 runs: native and polyfill × LTR and RTL); `packages/lit/test/scoped-native.browser.test.ts`, `scoped-polyfill.browser.test.ts`; `packages/engine/test/embed.browser.test.ts` |
| 15 | **Implemented with stub auth**; JWT checks come with real auth in Phase 3 | `apps/embed-fixture/e2e/embed.spec.ts` ("AT-15: iframe panel"); `packages/embed/test/protocol.test.ts` |
| 16 | **Implemented** | `apps/dashboard/e2e/dashboard.spec.ts` |
| 17 | **Implemented** | `packages/token-compiler/test/*.test.ts`; `packages/tokens/test/pipeline.test.ts` |

## Components (Phase 0b, `packages/conformance`, registry-driven)

1. Single Button implementation exists **per runtime library** (one React, one Lit), and none in `apps/*/src`.
2. Single Input implementation exists **per runtime library**, and none in apps.
3. Single Card implementation exists **per runtime library**, and none in apps.

The React components are `packages/react/src/components/ui/{button,input,card}.tsx`; the Lit ones are `DsButton` (`button/ds-button.ts`), `DsInput` (`input/ds-input.ts`) and `DsCard` (`card/ds-card.ts`) under `packages/lit/src`.

## Lab switching (Phase 0b, `apps/lab`)

The lab keeps its theme, tenant and mode switchers and their `data-testid`s. Each preset (`default`, `material3`, `fluent2`) × tenant choice maps to one compiled system id (`material3`, `acme--material3`, …), applied as `data-ds-system` plus `data-ds-mode`.

4. Preset switch without reload: `data-ds-system` changes, and the computed brand colour and radius change. The choice persists across a reload.
5. Tenant switch without reload: same assertions as AT-4.
6. Default screenshot generated.
7. Material screenshot generated.
8. Fluent screenshot generated.
9. Screenshots are visually different.

## Static rules (Phase 0b, per runtime)

10. No hardcoded colors.
11. No Material tokens in components.
12. No Fluent tokens in components.

Conformance also enforces, for both runtimes and the apps: canonical `--ds-*` names only, no px/rem in component styles, logical properties only, every Tailwind class compiles, no arbitrary/opacity/palette classes, a token-only Tailwind theme (plus allow-listed breakpoints and containers), token-only `@theme`/`@utility`/`@apply` in app CSS, no length literals in app inline styles, no inline styles in Lit templates, and no Radix.

## New

13. **Runtime parity** (Phase 3). The lab renders the contract specimen in React and Lit for every fixture system × mode × LTR/RTL. Computed colours, radius, height and focus ring are equal; axe passes on both.
14. **Hostile host** (Phase 2b). `apps/embed-fixture` has aggressive body typography and colour, colliding `--ds-*` on `:root`, a rule targeting the widget tag directly, a host `ds-button`, a same-named `@font-face`, `html { font-size: 10px }`, and RTL. The element-clipped screenshot matches the clean page within `maxDiffPixelRatio` 0.001, and computed styles are equal. Runs with native scoped registries and again with the polyfill.
15. **Iframe panel** (Phase 2b with stub auth; Phase 3 with real auth). Launcher and panel tokens are equal. Messages from foreign origins or with wrong schemas are ignored. An expired or origin-mismatched JWT is rejected.
    - *Done (stub auth):* equal tokens and mode propagation; foreign-origin and same-page messages ignored by the loader; invalid schemas and non-parent messages ignored by the panel; the host's stub token reaches the panel, and without one the composer stays disabled; `panel.html` is served with `frame-ancestors`, the CDN with its cache policy. Keyboard (Enter/Space open, Escape closes, focus returns) and axe (WCAG 2.2 A/AA, light and dark) are tested alongside.
    - *Pending (Phase 3):* expired and origin-mismatched JWTs rejected.
16. **SSR first paint** (Phase 2a). The first HTML response contains `data-ds-system`, `data-ds-mode` and the `tokens.css` link. With emulated `prefers-color-scheme: dark` and mode=system, `data-ds-mode` is `dark` before the first `requestAnimationFrame`. With JavaScript disabled and an explicit mode cookie, the page renders in the correct mode.
    - *Done:* each host (`localhost`, `acme.localhost`, `globex.localhost`) is server-rendered with its system and versioned `tokens.css` link; with no cookie `data-ds-mode` is omitted and the inline `systemModeScript` resolves it before the first frame; an explicit `ds-mode` cookie is rendered on `<html>` by the server and works with JavaScript disabled; without JavaScript, `system` mode follows `prefers-color-scheme` through `tokens.css` alone; spoofed tenant headers are ignored on every route; `/ds` serves immutable versions and a 60 s `current.json`.
17. **Compiler publish gate** (Phase 1). The gate rejects incomplete, mistyped, `rem` or low-contrast input and malicious payloads (sanitizer fuzz tests). Authored values survive regeneration. Every preset × mode and ≥ 200 random seeds × mode either pass WCAG AA or yield a passing suggestion.
    - *Done:* `compile.test.ts` (specific sanitizer, type and completeness errors; `rem`, invalid and reserved ids, unknown presets; authored and pinned values survive regeneration; suggestions and the joint fix plan pass when applied; `publish` compiles and gates itself, so a forged result cannot publish); `sanitize.test.ts` (malicious values, 3,000 random payloads per type); `security.test.ts` (alias/`var()` expansion caps, input limits, prototype keys, surrogates); `generator.test.ts` ("WCAG corpus: 200 random seeds × both modes": every generated system passes, and random authored brand colours either pass or get a passing suggestion); `pipeline.test.ts` (every built-in system × mode).
    - *Also:* `compile.test.ts` proves the trusted built-in path (`compileBuiltIn`) is **byte-equal** to the static build for all three presets and all six fixture tenants.

## Contrast pairs (WCAG AA)

`contrastPairs` in `packages/tokens/src/contrast.ts`, checked for every built-in system × mode and by the publish gate:

| Foreground | Background | Min |
|---|---|---|
| `color.foreground.1` | `color.surface.canvas` | 4.5 |
| `color.foreground.1` | `color.surface.card` | 4.5 |
| `color.foreground.2` | `color.surface.card` | 4.5 |
| `color.foreground.2` | `color.surface.canvas` | 4.5 |
| `color.foreground.1` | `color.background.1` | 4.5 |
| `color.foreground.on-brand` | `color.brand.background` | 4.5 |
| `color.foreground.on-brand` | `color.brand.background-hover` | 4.5 |
| `color.foreground.on-brand` | `color.brand.background-pressed` | 4.5 |
| `color.brand.foreground` | `color.surface.card` | 4.5 |
| `color.status.danger.foreground` | `color.surface.card` | 4.5 |
| `color.status.danger.foreground` | `color.status.danger.background` | 4.5 |
| `color.status.success.foreground` | `color.surface.card` | 4.5 |
| `color.status.warning.foreground` | `color.surface.card` | 4.5 |
| `color.brand.stroke` | `color.background.1` | 3 |
| `color.stroke.accessible` | `color.surface.card` | 3 |
| `color.focus.stroke-outer` | `color.surface.canvas` | 3 |

One vendor exception (`vendorContrastExceptions`): Fluent 2 dark, `color.status.danger.foreground` on `color.surface.card`, 4.16:1. It applies only under a trusted `VendorTrust` (the preset itself, or a system extending it whose two tokens are still unmodified `base` values); see [DECISIONS.md](DECISIONS.md).
