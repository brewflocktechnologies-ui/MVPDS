# Acceptance Tests

> **Amended by [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md)** (§6, §7.1). AT-1–3 are per runtime; AT-4–9 are restated for the lab; AT-13–17 are new. Each item names the phase that delivers it.

## Components (Phase 0b, `packages/conformance`, registry-driven)

1. Single Button implementation exists **per runtime library** (one React, one Lit), and none in `apps/*/src`.
2. Single Input implementation exists **per runtime library**, and none in apps.
3. Single Card implementation exists **per runtime library**, and none in apps.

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

## New

13. **Runtime parity** (Phase 3). The lab renders the contract specimen in React and Lit for every fixture system × mode × LTR/RTL. Computed colours, radius, height and focus ring are equal; axe passes on both.
14. **Hostile host** (Phase 2b). `apps/embed-fixture` has aggressive body typography and colour, colliding `--ds-*` on `:root`, a rule targeting the widget tag directly, a host `ds-button`, a same-named `@font-face`, `html { font-size: 10px }`, and RTL. The element-clipped screenshot matches the clean page within `maxDiffPixelRatio` 0.001, and computed styles are equal. Runs with native scoped registries and again with the polyfill.
15. **Iframe panel** (Phase 2b with stub auth; Phase 3 with real auth). Launcher and panel tokens are equal. Messages from foreign origins or with wrong schemas are ignored. An expired or origin-mismatched JWT is rejected.
16. **SSR first paint** (Phase 2a). The first HTML response contains `data-ds-system`, `data-ds-mode` and the `tokens.css` link. With emulated `prefers-color-scheme: dark` and mode=system, `data-ds-mode` is `dark` before the first `requestAnimationFrame`. With JavaScript disabled and an explicit mode cookie, the page renders in the correct mode.
17. **Compiler publish gate** (Phase 1). The gate rejects incomplete, mistyped, `rem` or low-contrast input and malicious payloads (sanitizer fuzz tests). Authored values survive regeneration. Every preset × mode and ≥ 200 random seeds × mode either pass WCAG AA or yield a passing suggestion.
