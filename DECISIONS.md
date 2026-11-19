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

**As built (Phase 2a).** `@ds/react` ships `styles.css` (Tailwind 4, `@theme inline` with `--*: initial`, every value a `var(--ds-…)`, plus Tailwind's layout breakpoints and containers, which are the only non-token values allowed) and `bridge.css` (shadcn variables and utility names mapped to canonical tokens). The rules are conformance tests (`packages/conformance/test/tailwind.test.ts`), not lint: every class must compile; arbitrary values, opacity modifiers and palette classes are rejected; physical left/right is rejected in favour of logical properties.

## ADR: Hybrid chat isolation

**Context.** Embeds run on untrusted host pages with arbitrary CSS, colliding element names and strict CSP.

**Decision.** The launcher and light embeds are shadow DOM in the page, with tokens and resets on an inner `.ds-root` (never `:host`) and scoped custom element registries. The conversation panel is an iframe on our origin, loading the same `tokens.css`, talking to the loader over a typed, origin-checked, versioned postMessage protocol. (§3.2)

**Consequences.** AT-14 (hostile host) and AT-15 (iframe panel). The scoped-registry polyfill is load-bearing for older browsers.

## ADR: Frozen design-system format and `data-ds-system`

**Context.** Phases 1, 2a and 2b must run in parallel, so the compiler output and the runtime selector must be fixed first.

**Decision.** The runtime selects **one** compiled design system via `data-ds-system` plus `data-ds-mode`, replacing `data-ds-theme` + `data-ds-tenant`. Each design-system version emits:
- `tokens.css`: both modes, selectors `[data-ds-system="id"][data-ds-mode="light|dark"]`;
- `tokens.json`: resolved maps per mode;
- `manifest.json`: id, label, version, `canonicalVersion`, `extends`, modes, per-token origins (`authored|generated|derived|base`), and two optional fields added in Phase 1 (see [ADR: Manifest provenance and contrast summary](#adr-manifest-provenance-and-contrast-summary)): `generators` and `contrast`.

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

**Consequences.** AT-14 runs with and without the polyfill. Radix dependencies and imports fail a conformance test (`no Radix anywhere`). The dashboard root layout is dynamic. AT-15 checks origin-mismatched and expired JWTs (Phase 3; Phase 2b ships a stub token handoff).

---

# Phase 1–2b ADRs (accepted 2026-11-20)

Decisions taken while building phases 1, 2a and 2b. They refine the proposal 001 ADRs above.

## ADR: Manifest provenance and contrast summary

**Context.** The Studio and reviewers need to see where a generated value came from and whether a version passed the gate, without recompiling.

**Decision.** `DesignSystemManifest` (`packages/tokens/src/system.ts`) gains two optional fields:
- `generators`: per mode, per `generated` token, its provenance (`rule`, `inputs`, `mcuSpecVersion`). Omitted when nothing was generated, so presets and fixture tenants are unchanged.
- `contrast`: per mode, a summary of the gate: `checked`, `failures` and `exceptions` (`fg`, `bg`, `min`, ratio rounded to 2 dp so output is byte-stable).

Both are written by `assembleSystem` in `@ds/tokens/compile`, which the static build and the token compiler share.

**Consequences.** The frozen format stays backward compatible (readers ignore unknown optional fields). Presets compiled by the compiler stay byte-equal to the static build (tested).

## ADR: Reserved design-system ids

**Context.** Tenant input must not be able to impersonate a built-in, because built-ins get privileges (vendor exceptions, `:root`).

**Decision.** On the tenant path (`compileDesignSystem`, `publish`), preset ids (`default`, `material3`, `fluent2`, and any preset passed in `presets`) and any id containing `--` are reserved; they belong to the static build's catalog (`<tenant>--<preset>` fixture ids). Only `compileBuiltIn`, for repo-owned sources, may use them. Only the platform `default` system paints `:root`.

**Consequences.** Tenant ids are plain slugs such as `acme`. A reserved id is a compile error (`reserved: …`), so it can never be published.

## ADR: `VendorTrust` for vendor contrast exceptions

**Context.** Fluent 2's official dark danger text is 4.16:1 on the card surface. We keep vendor fidelity for the preset, but a tenant must not inherit a pass for values it changed, nor claim the exception by naming itself `fluent2` in a manifest.

**Decision.** Who may claim a vendor exception is a `VendorTrust` passed by trusted code, never read from a manifest or id (`packages/tokens/src/contrast.ts`):
- `{ kind: 'preset', preset }`: the system is that preset, compiled from the repo's vendor sources (static build, `compileBuiltIn`);
- `{ kind: 'extends', preset }`: the system extends that preset; an exception covers a pair only while both of its tokens still have origin `base`.

Tenant compiles get `extends` trust for their `extends` preset, or none. Built-ins get it from `builtInPrivileges(id, extends)`. A ratio that regresses below the documented one still fails.

**Consequences.** A tenant that edits either token of an excepted pair must pass 4.5:1 on its own. The only listed exception is Fluent 2 dark `color.status.danger.foreground` on `color.surface.card`.

## ADR: Tenant from the Host header only

**Context.** The first dashboard draft had a `proxy.ts` (Next 16 proxy, formerly middleware) that resolved the tenant from the host and forwarded it to the app in a request header. The proxy overwrote that header on the routes it matched, but its matcher skipped some routes (`/ds/`, static assets), where a client could send the header itself.

**Decision.** `proxy.ts` is removed. The tenant comes from the `Host` header only (`apps/dashboard/src/tenants.ts`, `tenantForHost`); unknown hosts get the default tenant, never another tenant. Deployments must make `Host` trustworthy: behind a proxy or CDN, forward only allow-listed host names, and never derive the tenant from `X-Forwarded-Host` unless the proxy overwrites it.

**Consequences.** An e2e test sends spoofed headers to every route, including those the proxy used to skip. Local tenants are `localhost`, `acme.localhost` and `globex.localhost`.

## ADR: Scoped registries: native first, polyfill with aliases

**Context.** Embeds share the page's global custom element registry with the host, which may define the same tag names (the hostile fixture defines its own `ds-button`). Native scoped registries are Baseline only since late 2026; the browser floor needs the polyfill.

**Decision.** `@ds/lit`'s `ScopedElementsMixin` gives each composite component class its own `CustomElementRegistry`, attached to its shadow roots. Natively: `attachShadow({ customElementRegistry })`. Otherwise `@webcomponents/scoped-custom-element-registry` is loaded, only when `needsScopedRegistryPolyfill()` says so (the embed loader checks before fetching the polyfill chunk; `@ds/lit/define` awaits it). The polyfill delegates to native definitions by tag name, so a tag the page defined before the polyfill loaded cannot be scoped; under the polyfill each internal tag therefore gets a unique alias (`ds-icon-button-scoped-N`). Templates get the tag from `this.scopedTag(name)` with `lit/static-html.js` and never hard-code internal tag names. The embed defines exactly one global tag, versioned: `ds-chat-widget-v1`.

**Consequences.** AT-14 runs with native registries and with the polyfill forced. Internal tags may differ between browsers, so tests and CSS select by role or part, not by internal tag name.

## ADR: Lit `ds-card` uses `heading` / `subheading`

**Context.** The React `Card` takes `title` and `subtitle`. On a custom element, `title` is the global HTML attribute that shows a tooltip.

**Decision.** `<ds-card>` takes `heading` and `subheading` for the same contract slots.

**Consequences.** AT-13 parity maps React `title`/`subtitle` to Lit `heading`/`subheading`. Other attribute names match the React contract where no global attribute conflicts.
