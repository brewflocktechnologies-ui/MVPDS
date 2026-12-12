---
name: run-regression
description: Run the full regression for this repo from a clean slate — stop all servers, clean build outputs, reinstall, build, typecheck, unit/browser/conformance tests, packaging, all e2e suites (lab, dashboard, embed in 3 browsers) with parallel agents, then live smoke checks — and report GREEN/RED against docs/regression/CHECKLIST.md. Use whenever the user says "run regression", "regression test", "full regression", or asks to verify everything still works end to end.
---

# Run regression

The checklist is the source of truth: read `docs/regression/CHECKLIST.md` first and follow its phases, commands, baselines and pass criteria exactly. This skill says how to execute it with agents and how to report.

## Ground rules

- **Never change code or tests to make the run pass.** A regression run only observes and reports. If the user asked to fix things too, finish and report the run first.
- **Don't discard user work.** Record `git status` first. `pnpm clean:slate --outputs` only deletes build/test outputs, never sources.
- **Run commands from the repo root**, in PowerShell. Use long timeouts: e2e suites take up to 5 minutes, typecheck up to 10. Use background runs for anything over 2 minutes.
- **A failure is re-run alone once** (that single test, `--retries=0`) before it's called a regression. Report both runs.
- Keep a task list (one step per phase) so the user can follow progress.

## Execution

### 1. Phases 0–1, yourself, sequentially

Do these yourself; everything else depends on them:

1. `git status -sb`, `git log --oneline -1`.
2. `pnpm clean:slate --outputs`. If it prints `BLOCKED`, stop and report: a foreign process holds a platform port.
3. `pnpm install --frozen-lockfile`.
4. Browsers: `pnpm playwright:install`, then `pnpm --filter embed-fixture exec playwright install firefox webkit`.
5. `pnpm tokens`, `pnpm typecheck`, `pnpm test --force`. Capture every package's test count and the size-limit lines.

If Phase 1 fails, stop: report RED with the failing output. The later phases would only add noise.

### 2. Phases 2–3 in parallel agents

Spawn four general-purpose agents in one message, all in the background, each owning one command and its ports:

| Agent | Command | Baseline |
|---|---|---|
| packaging | `pnpm pack:check`, then `pnpm registry`, then `pnpm storybook:build` | all exit 0 |
| lab-e2e | `pnpm playwright` | the baseline in the checklist (phase 3.1) |
| dashboard-e2e | `pnpm dashboard:e2e` | the baseline in the checklist (phase 3.2) |
| embed-e2e | `pnpm embed:e2e` | the baseline in the checklist (phase 3.3) |

Brief each agent with:
- the exact command;
- the baseline;
- "the repo is already built; don't run `pnpm install`, `pnpm clean:slate` or any other suite";
- "don't modify any file except reverting `apps/lab/screenshots` anti-aliasing noise (lab agent only, after checking for a visible difference)";
- "on failure, re-run each failing test alone once with `--retries=0` and capture both results, the error, and the trace or screenshot path";
- "report: command, exit code, passed/failed/skipped counts, and for each failure the test name, both run results, the first error lines and your diagnosis (regression vs load flake)".

Running the three e2e suites at once loads the machine. If a failure only appears in parallel and passes alone, call it a load flake, not a regression.

Wait for all four notifications. Never predict their results.

### 3. Phase 4 yourself, after every agent has finished

1. Start `pnpm platform` in the background. Wait until its log shows `ready` for all four servers. Read the output file once a minute; it needs up to about 3 minutes.
2. `pnpm smoke`: expect the count in checklist 4.2 (all checks passed; `DS_CATALOG_TOKEN` exported adds the catalogue checks).
3. Visual spot checks in the browser pane, per checklist 4.3: screenshot or read each page, check the console for errors.
4. `pnpm clean:slate`: expect `clean`, with all ports free.

### 4. Phase 5: report

- Write the report template from the checklist to `test-results/regression-report.md` (gitignored) and give its content in chat.
- **GREEN** only if every gate passed with counts at or above the baseline.
- List findings with evidence: failing command, output excerpt, re-run result, likely cause and owning package.
- If counts went up legitimately (new tests on `main`), say so and offer to update the baselines in `docs/regression/CHECKLIST.md`. Don't edit it unasked.
- Close with the wrap-up box. When something is RED, offer to fix it as the next step.
