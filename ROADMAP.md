# Roadmap

Phases from [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md) §7.2.

- **0a. Upgrades** (done): React 19.3, Style Dictionary 5.8.
- **0b. Foundations** (done): ADRs and spec amendments, engine split (`@ds/engine`, `/react`, `/next`, `/embed`), `data-ds-system` migration, canonical 1.1.0 with derive-or-root, frozen output format and filesystem `DesignSystemStore`, `packages/conformance`, `apps/web` → `apps/lab`, `apps/storybook`.
- **1. Token compiler and BYODS**: importers (DTCG, Figma, Tokens Studio, shadcn CSS, M3/Fluent, seed), sanitizer, mode generator, publish gate.
- **2a. `@ds/react` and dashboard**: Tailwind 4 bridge, Base UI core components, Next 16 shell with SSR first paint. Parallel with 1 and 2b.
- **2b. `@ds/lit` and `@ds/embed`**: Lit primitives and chat components, loader, iframe panel, embed fixture. Parallel with 1 and 2a.
- **3. Integration**: runtime parity matrix (AT-13), real JWT auth.
- **4. Design System Studio and delivery**: store vendor, templates and seed wizard, import and mapping UI, publish and rollback.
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
