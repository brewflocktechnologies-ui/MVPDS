# Roadmap

Phases from [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md) §7.2.

- **0a. Upgrades** (done): React 19.3, Style Dictionary 5.8.
- **0b. Foundations** (done): ADRs and spec amendments, engine split (`@ds/engine`, `/react`, `/next`, `/embed`), `data-ds-system` migration, canonical 1.1.0 with derive-or-root, frozen output format and filesystem `DesignSystemStore`, `packages/conformance`, `apps/web` → `apps/lab`, `apps/storybook`.
- **1. Token compiler and BYODS** (done): `@ds/token-compiler` with importers (DTCG 2025.10 and resolver, shadcn theme CSS, presets, seed), sanitizer with input limits, HCT mode generator (seed, dark-from-light, light-from-dark, brand states) with provenance, WCAG publish gate with suggestions and a joint fix plan, `publish` to a `DesignSystemStore`; shared `@ds/tokens/compile` (presets byte-equal to the static build); reserved ids and `VendorTrust`. There is no dedicated Figma or Tokens Studio importer; they come in as DTCG.
- **2a. `@ds/react` and dashboard** (done): shadcn on Base UI with Tailwind 4 (`styles.css` token theme, `bridge.css`), `@ds/components` retired, Next 16 dashboard with SSR first paint, tenant from Host, mode cookie, `/ds` local CDN; conformance for Tailwind classes, logical properties and Radix.
- **2b. `@ds/lit` and `@ds/embed`** (done): Lit primitives and chat components with scoped registries (polyfill fallback), 1 kB loader, shadow-DOM launcher, iframe panel with a typed postMessage protocol (stub auth), `apps/embed-fixture`, size-limit budget; AT-14 and AT-15 (stub auth) pass.
- **3. Integration** (in progress): runtime parity matrix (AT-13), real JWT auth (completes AT-15).
- **4. Design System Studio and delivery** (in progress): store vendor, templates and seed wizard, import and mapping UI, publish and rollback.
- **5. Distribution and hardening**: private shadcn registry, `@ds/lit` on npm, Storybook 10, host CSP docs.

## Pulled forward from the old Phase 2 roadmap

- Tenant Theme Upload → Phases 1 and 4 (BYODS)
- Figma Integration → Phase 1 (DTCG export importer) and Phase 4 (Studio import)
- Tailwind Adapter → Phase 1 (shadcn theme CSS importer) and Phase 2a (bridge)

## Later

- Carbon Adapter
- Primer Adapter
- Polaris Adapter
- AI Assisted Token Mapping
- Design System Marketplace
