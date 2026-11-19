# Human Validation

## Start

pnpm install
pnpm dev

Open the lab:
http://localhost:5173

## Verify (lab)

1. Dashboard demo loads.
2. Open Settings. It has theme, tenant and mode pickers.
3. Switch Default -> Material.
4. Verify Button/Input/Card change.
5. Switch Material -> Fluent.
6. Verify Button/Input/Card change.
7. Switch tenant Platform -> Acme -> Globex. Verify the brand colour changes.
8. Switch mode Light -> Dark -> System. Verify colours change and nothing reloads.
9. In DevTools, `<html>` shows `data-ds-system` (e.g. `acme--material3`) and `data-ds-mode`.
10. Reload. The same choice is restored with no flash.
11. Open Token Inspector.
12. Verify token values change, including the new `size.unit` and status border tokens.

## Studio (Phase 4)

Placeholder: onboard a tenant from a Figma DTCG export and from brand basics; review light/dark side by side; publish and roll back.

## Embed on the fixture page (Phase 2b)

Placeholder: open `apps/embed-fixture`; verify the widget looks the same as on a clean page and the panel opens.

## RTL (Phase 2b / 3)

Placeholder: switch to RTL in the lab and the embed fixture; verify layout mirrors and nothing clips.

## Tests

pnpm test
pnpm playwright
pnpm storybook
