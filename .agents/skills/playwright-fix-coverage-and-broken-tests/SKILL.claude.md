---
name: playwright-fix-coverage-and-broken-tests
description: Use when a PR has failing Playwright tests or an existing coverage-gap plan that needs implementing
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: claude
---

# Playwright Fix Coverage & Broken Tests (Claude Code)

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

Use Bash to run the suite and the coverage script; Read to inspect failure traces and `coverage-gap-plan.md`; Write/Edit to fix or add test files. This is the one Playwright skill in this kit where editing test files is the expected outcome — unlike `playwright-coverage-gap-analysis-plan`, which stays read-only.

1. Run the suite: `npx playwright test --reporter=list --trace on`. Read each failure's error and trace (`npx playwright show-trace`) rather than guessing from the assertion message alone.
2. Classify each failure: **flaky/stale test** (selector renamed, timing assertion, stale copy) — fix the test; **real regression** (the test correctly asserts intended behavior and the app now violates it) — stop, report it to the user with the trace evidence, and do not edit the test to make it pass without the user's explicit sign-off that the new behavior is intentional.
3. Fix flaky/stale tests using `playwright-test-authoring`'s conventions: role/test-id locators over brittle CSS, web-first assertions over `waitForTimeout`.
4. Once the suite is green (or remaining reds are confirmed regressions the user has acknowledged), read `coverage-gap-plan.md`. For each unchecked item: write the described test, run it in isolation (`npx playwright test <file> -g "<test name>"`), and confirm it actually exercises the previously-missing line — temporarily revert the source line and confirm the new test now fails, to prove it isn't trivially true, then restore the source.
5. Re-run coverage and the gap script: `npx c8 --reporter=json npx playwright test`, then `node ../playwright-coverage-gap-analysis-plan/scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json`. Don't hand-count lines from the diff yourself.
6. Report before/after gap counts and which items remain (with a reason) rather than a bare "done."

## Common Mistakes

- Adding `waitForTimeout` to silence a flaky test instead of reading the trace to find the real race condition.
- Editing a test's assertion to match a regressed value without flagging it to the user first — this erases the evidence a regression happened.
- Writing a test that reaches the previously-uncovered line but asserts something trivially true; always sanity-check by reverting the source and confirming the test then fails.
- Reporting "fixed" without re-running `diff-coverage-gaps.js` to confirm the gap actually closed.
