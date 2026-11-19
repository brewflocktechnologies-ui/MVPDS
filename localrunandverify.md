# Local run and verification

How to run the platform locally and verify it, automatically and by hand. Each phase of [proposal 001](docs/proposals/001-lit-and-shadcn-component-libraries.md) adds a section here.

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 or later (Style Dictionary 5 requires it) | `node --version` |
| pnpm | 10.x (`packageManager` pins 10.16.0) | `pnpm --version` |
| Git | any recent | `git --version` |

Commands are written for PowerShell on Windows; they work the same in bash.

## 2. First-time setup

```powershell
pnpm install
```

```powershell
pnpm playwright:install
```

The second command downloads Chromium once. Both the end-to-end suite and the Vitest browser-mode tests use it.

## 3. Automated quality gates

Run these in order; each must pass before a phase is committed.

```powershell
pnpm tokens
```

Builds every design system into `packages/tokens/dist/`: `ds/<id>/<version>/{tokens.css,tokens.json,manifest.json}`, `ds/<id>/current.json`, `css/all.css` and `systems.json`. Expect 9 lines starting `system` (3 presets + 2 fixture tenants × 3 presets).

```powershell
pnpm typecheck
```

```powershell
pnpm test
```

Runs every Vitest suite through Turbo:

| Package | What it proves |
|---|---|
| `@ds/tokens` | canonical contract and versioning, derive rules, adapters, frozen output format, filesystem store, WCAG AA for every design system × mode |
| `@ds/engine` | core, React provider, server helpers, embed theming (jsdom) **and** a real-Chromium test that a hostile host page cannot override embed tokens |
| `@ds/components` | Button, Input, Card behaviour and accessibility |
| `@ds/conformance` | architecture rules (one implementation per component per runtime, no hardcoded colours, canonical tokens only) and the component contract |
| `lab` | app shell, switchers, Settings, Token Inspector |

```powershell
pnpm playwright
```

The end-to-end regression suite (13 tests) against the lab in Chromium. It also writes full-page screenshots to `apps/lab/screenshots/`. Any change in those PNGs shows up in `git status` and is worth a visual check.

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

## 5. Run Storybook

```powershell
pnpm storybook
```

Open http://localhost:6006.

### Human verification: Storybook

1. Use the toolbar's Theme, Tenant and Mode menus on any Button, Input or Card story: the component restyles without reload.
2. Open **Showcase → Themes side by side**: three columns, one per preset, rendered by the same components.
3. Open **Showcase → Light and dark**: every preset in both modes.

## 6. Troubleshooting

- **`Cannot find module '../dist/systems.json'`** or missing CSS: run `pnpm tokens` (direct `pnpm --filter` commands don't build tokens first).
- **Browser tests fail to launch Chromium:** run `pnpm playwright:install`.
- **A stale selection after an upgrade** (e.g. an old `{theme, tenant}` value in `mvpds`) is ignored and falls back to Default; clear it with DevTools → Application → Local Storage.
