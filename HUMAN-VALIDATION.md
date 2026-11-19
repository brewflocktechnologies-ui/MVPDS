# Human Validation

Phases 0a, 0b, 1, 2a and 2b are done; Phase 3 (runtime parity, real auth) and Phase 4 (Studio) are in progress. Detailed steps, expected values and troubleshooting: [localrunandverify.md](localrunandverify.md).

## Start

pnpm install
pnpm playwright:install

## Verify the lab (Phase 0b)

pnpm dev, then open http://localhost:5173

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

## Verify the dashboard (Phase 2a, done)

pnpm dashboard, then open http://localhost:3000, http://acme.localhost:3000 and http://globex.localhost:3000

1. Each host shows its tenant (Platform, Acme Corp, Globex) and brand on first paint; `<html>` carries `data-ds-system` in the page source.
2. Settings → Colour mode: Light, Dark and System switch without a reload; the `ds-mode` cookie is set and the server renders the mode after a reload.
3. With JavaScript disabled and the cookie set to dark, the page is still dark.
4. DevTools → Network: `/ds/<id>/<version>/tokens.css` is `immutable`; `/ds/<id>/current.json` has `max-age=60`.

## Verify the embed on the fixture pages (Phase 2b, done)

pnpm embed:fixture, then open http://localhost:5174/clean.html and http://localhost:5174/hostile.html

1. The chat launcher looks the same on the clean and the hostile page.
2. Clicking it opens the panel with the same colours; the composer is enabled (stub token).
3. Keyboard: Tab to the launcher, Enter opens and focuses the message box, Escape closes and returns focus to the launcher.
4. RTL: open `clean-rtl.html` and `hostile-rtl.html`. The launcher moves to the bottom-left and both pages still match.

## Verify the token compiler (Phase 1, done)

pnpm --filter @ds/token-compiler test

Or compile a system from brand basics with the snippet in localrunandverify.md §7: it prints `passed: true errors: 0`.

## Runtime parity (Phase 3, in progress)

Placeholder: in the lab, the React and Lit specimens look identical for every fixture system, mode and direction (AT-13).

## Embed auth (Phase 3, in progress)

Placeholder: the embed works with a real short-lived JWT; an expired or origin-mismatched token is rejected.

## Studio (Phase 4, in progress)

Placeholder: onboard a tenant from a Figma DTCG export and from brand basics; review light/dark side by side; publish and roll back.

## Tests

pnpm test
pnpm playwright
pnpm dashboard:e2e
pnpm embed:e2e
pnpm storybook
