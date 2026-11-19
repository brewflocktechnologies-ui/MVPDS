# Local run and verification

How to run the platform locally and verify it, automatically and by hand. Each phase of [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md) adds a section here. Covered so far: Phase 0b (lab, Storybook), Phase 1 (token compiler), Phase 2a (`@ds/react`, dashboard) and Phase 2b (`@ds/lit`, `@ds/embed`, embed fixture).

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 or later (Style Dictionary 5 requires it) | `node --version` |
| pnpm | 10.x (`packageManager` pins 10.16.0) | `pnpm --version` |
| Git | any recent | `git --version` |
| Chromium or Chrome | for the manual checks; `*.localhost` must resolve to loopback (Chrome, Edge and Firefox do this) | |

Commands are written for PowerShell on Windows; they work the same in bash. Free ports: 3000 (dashboard), 3100 (dashboard e2e), 5173 (lab), 5174 and 5175 (embed fixture), 6006 (Storybook).

## 2. First-time setup

```powershell
pnpm install
```

```powershell
pnpm playwright:install
```

The second command downloads Chromium once. The end-to-end suites and the Vitest browser-mode tests (`@ds/engine`, `@ds/lit`) all use it.

## 3. Automated quality gates

Run these in order; each must pass before a phase is committed.

```powershell
pnpm tokens
```

Builds every design system into `packages/tokens/dist/`: `ds/<id>/<version>/{tokens.css,tokens.json,manifest.json}`, `ds/<id>/current.json`, `css/all.css` and `systems.json`. Expect 9 lines starting `system`, each `79 tokens × 2 modes` (3 presets + 2 fixture tenants × 3 presets), then `css    all.css              9 design systems bundled`.

```powershell
pnpm typecheck
```

Runs `tsc` in every package. Turbo runs every `build` first, so this also runs `next build` for the dashboard, both `@ds/embed` builds, `cem analyze` for `@ds/lit` and the lab's Vite build. Expect a few minutes.

```powershell
pnpm test
```

Runs every Vitest suite through Turbo (14 tasks), then `size-limit` for the embed. Current counts (460 tests):

| Package | Tests | What it proves |
|---|---|---|
| `@ds/tokens` | 81 | canonical contract and versioning, derive rules, adapters, frozen output format, filesystem store, WCAG AA for every design system × mode |
| `@ds/token-compiler` | 145 | presets and fixture tenants byte-equal to the static build; DTCG, resolver, shadcn and preset importers; sanitizer (incl. 3,000-payload fuzz); HCT generator; 200-seed WCAG corpus; publish gate; security limits |
| `@ds/engine` | 26 | core, React providers, server helpers, embed theming (jsdom) **and** a real-Chromium test that a hostile host page cannot override embed tokens |
| `@ds/react` | 36 | Button, Input, Card behaviour and accessibility |
| `@ds/lit` | 58 | Lit primitives and chat components in real Chromium: form association, focus, theming, native and polyfilled scoped registries |
| `@ds/embed` | 42 | embed config validation and the postMessage protocol schemas; then `size-limit` |
| `@ds/conformance` | 57 | one implementation per component per runtime, no hardcoded colours, canonical tokens only, Tailwind and Lit rules, logical properties, no Radix, component contract |
| `dashboard` | 7 | published-version resolver: TTL cache, shared lookups, last-known-good, fallback |
| `lab` | 8 | app shell, switchers, Settings, Token Inspector |

`size-limit` (part of `@ds/embed`'s `test`, or `pnpm --filter @ds/embed size` after a build) checks the built embed:

| Bundle | Limit (gzip) | Current |
|---|---|---|
| `loader.js` | 15 kB | 1.03 kB |
| launcher chunk with Lit and shared chunks | 35 kB | 15.42 kB |
| panel (loaded on demand) | informational | 26.36 kB |

```powershell
pnpm playwright
```

The lab end-to-end suite (13 tests) in Chromium. It also writes full-page screenshots to `apps/lab/screenshots/`. Changed PNGs show up in `git status`; re-runs often differ only by anti-aliasing noise. Look at them, and revert with `git checkout -- apps/lab/screenshots` when nothing visible changed.

```powershell
pnpm dashboard:e2e
```

The dashboard end-to-end suite (14 tests). It runs `next build` and `next start` on its own port, **3100**, and never reuses a running server, so stop anything on 3100 first. It covers SSR first paint for all three hosts, the mode cookie with JavaScript disabled, `system` mode before the first animation frame, spoofed tenant headers, the mode picker and the `/ds` cache headers.

```powershell
pnpm embed:e2e
```

The embed end-to-end suite (13 tests): AT-14 (hostile host equals clean host, native and polyfilled registries, LTR and RTL), AT-15 (panel tokens, foreign-origin and bad-schema messages, stub auth, `frame-ancestors` and CDN cache policy), keyboard and axe (WCAG 2.2 A/AA, light and dark). It builds `@ds/embed` first and starts the fixture itself (or reuses one already running on 5174).

```powershell
pnpm --filter storybook exec storybook build -o storybook-static --quiet
```

Proves Storybook still builds (output is gitignored).

## 4. Run the lab

```powershell
pnpm dev
```

Open http://localhost:5173. The lab is the internal app that exercises every built-in design system.

### Human verification: lab (Phase 0b)

1. **Dashboard loads.** You see the header with Theme, Tenant and Mode pickers, KPI cards and a primary button.
2. **Switch theme.** Click Default, Material 3, Fluent 2 in the header. The primary button changes colour and corner radius each time and the page never reloads.
3. **Switch tenant.** With Fluent 2 selected, click Acme Corp, then Globex. The brand colour changes (orange, then magenta) and the header name changes. In DevTools → Elements, `<html>` shows `data-ds-system="acme--fluent2"`, then `globex--fluent2`. With Platform it is the bare preset id, e.g. `fluent2`.
4. **Switch mode.** Click Dark, then Light. Canvas, cards and text change; `<html>` shows `data-ds-mode` and `style="color-scheme: …"`.
5. **System mode.** Click System. In DevTools → Rendering, set "Emulate CSS prefers-color-scheme" to dark, then light. The page follows live; the System button shows the resolved mode.
6. **Persistence without flash.** Choose Acme Corp, Fluent 2, Dark, then reload. The page comes back in the same state with no light flash. Application → Local Storage → `mvpds` holds `{"system":"acme--fluent2","mode":"dark"}`.
7. **Settings.** Open Settings. The Appearance card offers the same Theme, Tenant and Colour mode choices; they drive the same state as the header.
8. **Token Inspector.** Open Token Inspector.
   - The summary shows the theme, tenant, mode and 79 tokens.
   - Under Acme, brand tokens show origin `authored` and the rest `base`. Under a preset alone, a few tokens show `derived` (e.g. `size.unit`, and on Material 3 the success/warning borders).
   - The Contrast table lists the WCAG checks. Under Fluent 2 + Dark, `color.status.danger.foreground` shows Fail at 4.16:1 (the documented vendor exception).
   - Type `radius` in the filter: only radius tokens remain.

## 5. Run the dashboard

```powershell
pnpm dashboard
```

Builds tokens, then starts `next dev` on port 3000. The tenant comes **only** from the host name:

| URL | Tenant | Design system |
|---|---|---|
| http://localhost:3000 | Platform | `default` |
| http://acme.localhost:3000 | Acme Corp | `acme--fluent2` |
| http://globex.localhost:3000 | Globex | `globex--material3` |

Any other host falls back to Platform.

### Human verification: dashboard (Phase 2a)

1. **Tenants by host.** Open the three URLs above. The header shows Platform, Acme Corp and Globex, and the primary button ("New report") takes each brand's colour and shape. In DevTools → Elements, `<html>` shows the matching `data-ds-system`, and `<head>` links `/ds/<id>/<version>/tokens.css`.
2. **Server-rendered first paint.** View the page source (Ctrl+U): `<html>` already carries `data-ds-system`, the `tokens.css` link is there, and with no mode cookie there is no `data-ds-mode` (the small inline script resolves `system` before paint).
3. **Mode picker.** Open Settings and click Dark, Light, System. The page restyles without a reload. Application → Cookies shows `ds-mode` set to the choice (`Path=/`, `SameSite=Lax`, one year). After a reload, view the source again: the server now renders `data-ds-mode="dark"` and `style="color-scheme:dark"` on `<html>`.
4. **System mode follows the OS.** With System selected, set DevTools → Rendering → "Emulate CSS prefers-color-scheme" to dark, then light. The page follows live. With Dark or Light selected, it does not.
5. **No-JS check.** DevTools → Command menu (Ctrl+Shift+P) → "Disable JavaScript", then reload. With the cookie set to dark, the page is still dark; with System, it follows the emulated scheme through `tokens.css` alone. Re-enable JavaScript afterwards.
6. **`/ds` caching headers.** DevTools → Network, reload, and select the `tokens.css` request: `Cache-Control: public, max-age=31536000, immutable`. Open http://localhost:3000/ds/default/current.json: `{"version":"0.1.0"}` with `Cache-Control: public, max-age=60, stale-while-revalidate=600`. Any other path under `/ds/` (for example `/ds/default/0.1.0/other.txt`) is a 404 with `no-store`.
7. **Spoofed headers are ignored.** Optional, from a terminal: `curl.exe -s -H "X-Forwarded-Host: acme.localhost" http://localhost:3000/ | Select-String data-ds-system` still shows `default`.

## 6. Run the embed fixture

```powershell
pnpm embed:fixture
```

Builds tokens and `@ds/embed`, then serves two origins from one command:
- **http://localhost:5174**: host pages (`apps/embed-fixture/pages`): `clean.html`, `hostile.html`, and an RTL variant of each (`clean-rtl.html`, `hostile-rtl.html`);
- **http://localhost:5175**: "our origin", the embed build at `/embed/v1/` and the design-system CDN at `/ds/` (`cdn-server.ts`).

Each page loads `http://localhost:5175/embed/v1/loader.js` with `data-system="acme--fluent2"` and `data-mode="system"`. After an embed source change, rerun the command (the embed is built, not served by Vite HMR).

### Human verification: embed (Phase 2b)

1. **Identical launcher.** Open http://localhost:5174/clean.html and http://localhost:5174/hostile.html side by side. The hostile page has Comic Sans, magenta uppercase body text, `html { font-size: 10px }`, red/zero-radius `--ds-*` overrides and its own `ds-button`, but the Acme chat launcher in the bottom inline-end corner looks the same on both pages.
2. **Panel opens.** Click the launcher. The conversation panel (an iframe from `localhost:5175`) opens with the same Acme colours and radius as the launcher; the composer is enabled because the page's stub `getToken` supplied a token.
3. **Keyboard.** Reload, press Tab until the launcher is focused, press Enter: the panel opens and focus moves to the Message box. Press Escape: the panel closes and focus returns to the launcher. Space opens it too, and the panel's close button also returns focus to the launcher.
4. **RTL.** Open http://localhost:5174/clean-rtl.html and http://localhost:5174/hostile-rtl.html. The launcher sits in the bottom-left corner (it is placed with logical properties), and the two pages still match.
5. **Mode.** With DevTools → Rendering → "Emulate CSS prefers-color-scheme" switch between dark and light: launcher and open panel both follow.
6. **Isolation in DevTools.** In Elements, `<ds-chat-widget-v1>` has a shadow root; tokens sit on its inner `.ds-root`, not on `:host`. Network shows `loader.js`, `current.json`, `tokens.json` and the hashed launcher chunk from 5175; the panel chunk loads only when you open the panel.

The polyfilled registry path is covered by `pnpm embed:e2e` (it hides the native API before load); current Chrome uses native scoped registries.

## 7. Try the token compiler

`@ds/token-compiler` has no UI yet (the Studio is Phase 4). The tests are the best tour: `packages/token-compiler/test/compile.test.ts` (compile, generate, gate, publish), `shadcn.test.ts`, `dtcg.test.ts` and `generator.test.ts` (the 200-seed corpus).

```powershell
pnpm --filter @ds/token-compiler test
```

To compile a system from brand basics yourself (after `pnpm tokens`):

```powershell
pnpm --filter @ds/tokens exec tsx -e "(async () => { const { builtInSystems } = await import('./src/catalog.ts'); const { compileDesignSystem } = await import('../token-compiler/src/index.ts'); const presets = builtInSystems.filter((s) => !s.manifest.extends); const { report } = await compileDesignSystem({ id: 'demo', label: 'Demo', version: '1.0.0', extends: 'default', source: { format: 'seed', seed: { primary: '#0F6CBD', corner: 'rounded', density: 'comfortable' } } }, { presets }); console.log('passed:', report.passed, 'errors:', report.errors.length, 'provenance:', report.provenance.light); })()"
```

Expected output:

```
passed: true errors: 0 provenance: { authored: 0, generated: 54, base: 25, derived: 0 }
```

Try `id: 'fluent2'` or `id: 'acme--x'`: the report's `errors` say the id is reserved. Seeds take `primary` (any CSS colour), optional `secondary`, `neutral` and `fontFamily`, `corner` (`sharp`, `rounded`, `pill`) and `density` (`compact`, `comfortable`). `report.contrast`, `report.suggestions` and `report.fix` explain any gate failure.

## 8. Run Storybook

```powershell
pnpm storybook
```

Open http://localhost:6006. Stories come from `packages/react` (the `@ds/react` components).

### Human verification: Storybook

1. Use the toolbar's Theme, Tenant and Mode menus on any Button, Input or Card story: the component restyles without reload.
2. Open **Showcase → Themes side by side**: three columns, one per preset, rendered by the same components.
3. Open **Showcase → Light and dark**: every preset in both modes.

## 9. Troubleshooting

- **`Cannot find module '../dist/systems.json'`** or missing CSS: run `pnpm tokens` (direct `pnpm --filter` commands don't build tokens first).
- **Browser tests fail to launch Chromium:** run `pnpm playwright:install`.
- **A stale selection after an upgrade** (e.g. an old `{theme, tenant}` value in `mvpds`) is ignored and falls back to Default; clear it with DevTools → Application → Local Storage.
- **`acme.localhost` does not load:** use a browser that resolves `*.localhost` to loopback (Chrome, Edge, Firefox). From scripts, send the host explicitly: `curl.exe -H "Host: acme.localhost:3000" http://127.0.0.1:3000/`.
- **The dashboard always shows Platform:** the tenant comes from the `Host` header only. Check the address bar host; headers such as `X-Forwarded-Host` are ignored by design.
- **`pnpm dashboard:e2e` fails to start:** port 3100 is in use. The suite never reuses a server; stop the other process.
- **Embed fixture: blank page corner or 404 for `loader.js`:** `packages/embed/dist` is missing or stale. Rerun `pnpm embed:fixture` (it builds the embed), or `pnpm --filter @ds/embed build`.
- **Embed fixture: port 5174 or 5175 in use:** both ports are strict. Stop the other server (often a previous `pnpm embed:fixture`).
- **`pnpm --filter @ds/embed size` fails with no files:** build first (`pnpm --filter @ds/embed build`).
- **Lit tests or a Vite build fail on decorators or `accessor` fields:** the config compiling `@ds/lit` needs `esbuild: { target: 'es2022' }`.
- **Token-compiler code fails in plain Node with a module-not-found error inside `@material/material-color-utilities`:** version 0.4.0 uses extensionless ESM imports. Run it through Vitest (which inlines it, `server.deps.inline`) or `tsx`, as in section 7.
- **`pnpm typecheck` is slow or fails in `next build`:** it runs every package build first; read the build error above the typecheck output.
