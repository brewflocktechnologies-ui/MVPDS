# Architectural Decisions

## Why Fluent 2 as Canonical Seed

Fluent 2 provides rich enterprise semantics for:
- Brand
- Foreground
- Background
- Navigation
- Status
- Focus
- Accessibility

This reduces invention of a custom vocabulary.

## Why DTCG

Industry standard token exchange format.

## Why Style Dictionary

Mature token transformation pipeline.

## Why Three Components Only

> **Superseded** by [ADR: One implementation per component per runtime](#adr-one-implementation-per-component-per-runtime) (2026-11-20).

Focus MVP on architecture validation, not component library development.

---

# Proposal 001 ADRs (accepted 2026-11-20)

Source: [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md). Section refs (§) point there.

## ADR: Bring your own design system, with generated modes

**Context.** Tenants were partial overrides layered over three fixed themes. Real tenants arrive with their own systems, often incomplete or light-only.

**Decision.** A tenant brings its design system in any form (DTCG, Figma, Tokens Studio, shadcn theme, Material/Fluent, or brand basics). The platform maps it to canonical, generates what is missing (any mode, or everything from a seed), contrast-gates, versions and publishes it. Precedence: authored > generated > base > derived (refined in Phase 0b: derive rules only fill tokens that neither the system nor its `extends` base provides, so authoring one token never rewrites a value the base set deliberately). Default / Material 3 / Fluent 2 become presets: templates plus a seed wizard. (§0, §2.2)

**Consequences.** A compiled system is a complete canonical set per mode, so the runtime no longer layers theme ⊕ tenant. Needs a token compiler (Phase 1) and the Studio (Phase 4).

## ADR: One implementation per component per runtime

**Context.** The dashboard is React (Next.js); the chat widget and embeds must survive arbitrary host pages, which needs Lit web components. "Exactly one Button" cannot hold across two runtimes.

**Decision.** One implementation per component **per runtime library** (`@ds/react`, `@ds/lit`), none in apps. `@ds/components` is retired in Phase 2a. Supersedes "Why Three Components Only".

**Consequences.** Architecture tests move to `packages/conformance` and are registry-driven. React and Lit are held to one component contract by AT-13 (runtime parity).

## ADR: shadcn strategy

**Context.** shadcn gives a large ecosystem, but its vocabulary is thinner than canonical (no control heights, success/warning, explicit hover/pressed).

**Decision.** Keep shadcn's shape. A generated bridge maps shadcn variables (`--primary`, `--radius`, …) to `--ds-*`. Tailwind scales are token-driven via `@theme inline` (`--spacing: var(--ds-size-unit)`). Fork only core components where the vocabulary is too thin. Core is fully canonical (lint errors); adopted blocks are themed through the bridge (warnings). (§4)

**Consequences.** Any shadcn or registry component is themed immediately; `shadcn diff` stays usable. The `--spacing` compile is verified in Phase 2a.

## ADR: Hybrid chat isolation

**Context.** Embeds run on untrusted host pages with arbitrary CSS, colliding element names and strict CSP.

**Decision.** The launcher and light embeds are shadow DOM in the page, with tokens and resets on an inner `.ds-root` (never `:host`) and scoped custom element registries. The conversation panel is an iframe on our origin, loading the same `tokens.css`, talking to the loader over a typed, origin-checked, versioned postMessage protocol. (§3.2)

**Consequences.** AT-14 (hostile host) and AT-15 (iframe panel). The scoped-registry polyfill is load-bearing for older browsers.

## ADR: Frozen design-system format and `data-ds-system`

**Context.** Phases 1, 2a and 2b must run in parallel, so the compiler output and the runtime selector must be fixed first.

**Decision.** The runtime selects **one** compiled design system via `data-ds-system` plus `data-ds-mode`, replacing `data-ds-theme` + `data-ds-tenant`. Each design-system version emits:
- `tokens.css`: both modes, selectors `[data-ds-system="id"][data-ds-mode="light|dark"]`;
- `tokens.json`: resolved maps per mode;
- `manifest.json`: id, label, version, `canonicalVersion`, `extends`, modes, per-token origins (`authored|generated|derived|base`).

Versions are stored through a `DesignSystemStore` interface. The filesystem implementation is `@ds/tokens/store`, laid out as `/ds/<id>/<version>/…` plus `current.json`.

Presets are `default`, `material3`, `fluent2`. Fixture tenants are compiled over every preset as `acme--material3`, `globex--fluent2`, and so on; `platform` is the preset itself. **Deviations from the proposal:** ids carry no `preset:` prefix, because colons are invalid in Windows paths; and `platform` over a preset is the bare preset id (`fluent2`, not `platform--fluent2`), because platform has no overrides. Ids are lowercase letters, digits and dashes (max 64, no Windows reserved names); versions are strict semver.

**Consequences.** The engine takes open ids and loaded maps. Engine entries: `@ds/engine` (framework-free core), `@ds/engine/react`, `@ds/engine/next` (server helpers), `@ds/engine/embed` (shadow-root theming on an inner `.ds-root`). The lab maps its theme and tenant switchers to the compiled id. Store vendor is chosen before Phase 4.

## ADR: Canonical versioning with derive-or-fallback

**Context.** The canonical layer must grow without breaking tenants who published earlier.

**Decision.** `canonical.ts` carries `canonicalVersion` (now **1.1.0**). Minor versions only add tokens. Every token is either derivable (`deriveRules` in `packages/tokens/src/derive.ts`) or a root token that falls back to the base; tokens added after 1.0.0 must be derivable. 1.1.0 adds `size.unit`, `color.status.success.border` and `color.status.warning.border` (79 tokens). Deprecations are aliases kept for one major.

**Consequences.** Enforced by a test. A canonical minor recompiles every published tenant into a new patch version.

## ADR: Embed and dashboard platform decisions (§10)

**Context.** Four open questions blocked Phases 2a, 2b and 3.

**Decision.**
1. **Browser floor for embeds:** last 2 evergreen versions, plus Safari/iOS ≥ 16.4 and Firefox ESR, with the scoped-registry polyfill. Older browsers get a "chat unavailable" fallback link.
2. **Next Cache Components:** off for `apps/dashboard`; revisit for the static route group.
3. **Radix:** banned everywhere; Base UI only. Adopted blocks are pulled with `-b base` or converted.
4. **Embed auth:** the tenant backend mints a short-lived (15 min) JWT bound to tenant, end user and the allow-listed embed origin. Anonymous chat would be a separate, rate-limited mode.

**Consequences.** AT-14 runs with and without the polyfill. Radix imports are a lint error. The dashboard root layout is dynamic. AT-15 checks origin-mismatched and expired JWTs.
