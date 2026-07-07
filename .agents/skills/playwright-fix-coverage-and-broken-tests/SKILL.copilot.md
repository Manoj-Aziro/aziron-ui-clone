---
name: playwright-fix-coverage-and-broken-tests
description: Use when a PR has failing Playwright tests or an existing coverage-gap plan that needs implementing
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: copilot
---

# Playwright Fix Coverage & Broken Tests (GitHub Copilot)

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

Run the suite and the coverage script through the VS Code integrated terminal; write test fixes in the editor. Unlike `playwright-coverage-gap-analysis-plan`, editing test files is the expected outcome of this skill.

1. Run the suite: `npx playwright test --reporter=list --trace on`. Inspect each failure's trace (`npx playwright show-trace trace.zip`, or the Playwright Test extension's trace viewer if installed) rather than guessing from the assertion message alone.
2. Classify each failure: **flaky/stale test** (selector renamed, timing assertion, stale copy) — fix the test; **real regression** (the test correctly asserts intended behavior and the app now violates it) — stop and report it to the user with the trace evidence rather than editing the test to make it pass.
3. Fix flaky/stale tests using `playwright-test-authoring`'s conventions: role/test-id locators over brittle CSS, web-first assertions over `waitForTimeout`.
4. Once the suite is green (or remaining reds are confirmed regressions the user has acknowledged), open `coverage-gap-plan.md`. For each unchecked item: write the described test, run it via the terminal or the Testing sidebar, and confirm it actually exercises the previously-missing line — temporarily comment out or revert the source change and confirm the new test now fails, then restore it.
5. Re-run coverage and the gap script: `npx c8 --reporter=json npx playwright test`, then `node ../playwright-coverage-gap-analysis-plan/scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json`.
6. Report before/after gap counts and which items remain (with a reason) rather than a bare "done."

## Common Mistakes

- Adding `waitForTimeout` to silence a flaky test instead of inspecting the trace to find the real race condition.
- Editing a test's assertion to match a regressed value without flagging it to the user first.
- Writing a test that reaches the previously-uncovered line but asserts something trivially true — always sanity-check by reverting the source and confirming the test then fails.
- Reporting "fixed" without re-running `diff-coverage-gaps.js` to confirm the gap actually closed.
