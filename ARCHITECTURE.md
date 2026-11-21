# Architecture

## Canonical Language
Use Fluent 2 semantic vocabulary as seed.

> **Update (2026-11-21):** the Material 3 and Fluent 2 presets were removed. The platform has one built-in source, Default, authored directly in canonical names (`identity` adapter). Tenants are Studio data that extend Default. The adapter layer remains for a future vendor source. See [DECISIONS.md](DECISIONS.md).

Default -> Identity adapter -> Canonical
Tenant (DTCG, shadcn CSS, seed; extends Default) -> Token compiler -> Canonical
Future Carbon / Primer -> Adapter -> Canonical

## Layers
External Theme
→ Adapter
→ Canonical Semantic Layer
→ Token Engine
→ Component Runtime
→ Application

## Design systems per tenant
A tenant has a default design system (its id is the tenant id, `default` until its first publish) and can add variants named `<tenant>--<variant>` in the Studio. Runtime selection is `data-ds-system` + `data-ds-mode`; a Theme selector is shown only when a tenant has more than one system.

## Canonical Domains
- Brand
- Foreground
- Background
- Surface
- Status
- Border
- Focus
- Typography
- Spacing
- Radius
- Elevation
