---
name: playwright-fix-coverage-and-broken-tests
description: Use when a PR has failing Playwright tests or an existing coverage-gap plan that needs implementing
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: codex
---

# Playwright Fix Coverage & Broken Tests (Codex CLI)

## Overview

Fixes failing Playwright tests and implements a `coverage-gap-plan.md` produced by `playwright-coverage-gap-analysis-plan` — the FIX counterpart to that skill. Distinguishes flaky/stale tests (fix the test) from real regressions (flag, don't hide), writes the tests described in the gap plan, and re-runs the coverage diff to confirm the gap actually shrank rather than assuming a new test file did the job.

## When to Use

- `npx playwright test` reports failures on the current branch and someone needs to fix them.
- A `coverage-gap-plan.md` already exists (from `playwright-coverage-gap-analysis-plan`) and its checklist items need to become real tests.
- Both at once: a PR has broken tests AND a coverage gap — fix the breakage first, then implement the plan against a green suite.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "node",
      "label": "Node.js installed",
      "check": {"kind": "binary", "value": "node"},
      "severity": "block",
      "install": "https://nodejs.org/en/download",
      "docs": "https://nodejs.org/en/docs"
    },
    {
      "id": "git",
      "label": "git installed (for re-running the coverage-gap diff after fixes)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block"
    }
  ]
}
```

## Workflow

Run the suite and the coverage script through Codex's sandboxed shell exec tool; use `apply_patch` to fix or add test files. Unlike `playwright-coverage-gap-analysis-plan`, editing test files is the expected outcome of this skill. Since browsers can't be observed interactively in the sandbox, rely on `--trace on` plus `npx playwright show-trace` (or reading the trace's JSON contents) instead of a live UI-mode session.

1. Run the suite: `npx playwright test --reporter=list --trace on`. Inspect each failure's error and trace rather than guessing from the assertion message alone.
2. Classify each failure: **flaky/stale test** (selector renamed, timing assertion, stale copy) — fix the test; **real regression** (the test correctly asserts intended behavior and the app now violates it) — stop and report it to the user with the trace evidence rather than editing the test to make it pass.
3. Fix flaky/stale tests using `playwright-test-authoring`'s conventions: role/test-id locators over brittle CSS, web-first assertions over `waitForTimeout`.
4. Once the suite is green (or remaining reds are confirmed regressions the user has acknowledged), read `coverage-gap-plan.md`. For each unchecked item: write the described test, run it in isolation (`npx playwright test <file> -g "<test name>"`), and confirm it actually exercises the previously-missing line — temporarily revert the source line via `apply_patch`, confirm the new test now fails, then restore the source.
5. Re-run coverage and the gap script: `npx c8 --reporter=json npx playwright test`, then `node ../playwright-coverage-gap-analysis-plan/scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json`.
6. Report before/after gap counts and which items remain (with a reason) rather than a bare "done."
7. If the sandbox blocks the browser launch itself (missing OS deps, no display), report that rather than trying to force it — that's `playwright-environment-setup`'s job, potentially outside the sandbox.

## Common Mistakes

- Adding `waitForTimeout` to silence a flaky test instead of inspecting the trace to find the real race condition.
- Editing a test's assertion to match a regressed value without flagging it to the user first.
- Writing a test that reaches the previously-uncovered line but asserts something trivially true — always sanity-check by reverting the source and confirming the test then fails.
- Reporting "fixed" without re-running `diff-coverage-gaps.js` to confirm the gap actually closed.
