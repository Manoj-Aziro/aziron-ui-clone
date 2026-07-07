---
name: playwright-fix-coverage-and-broken-tests
description: Use when a PR has failing Playwright tests or an existing coverage-gap plan that needs implementing
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
---

# Playwright Fix Coverage & Broken Tests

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

1. Run the suite to see current state: `npx playwright test --reporter=list`. Read every failure's actual error/trace, not just the pass/fail count.
2. Classify each failure before touching anything:
   - **Flaky/stale test** (selector renamed, timing-dependent assertion, test asserts on old UI copy): the *test* is wrong — fix the test.
   - **Real regression** (the test correctly asserts intended behavior and the application now violates it): the *application* is wrong — flag it to the user/team, don't edit the test to make it pass. Silencing a real regression by loosening or deleting the assertion hides a real bug.
3. Fix flaky/stale tests using the same conventions as `playwright-test-authoring`: replace brittle selectors with `getByRole`/`getByLabel`/`getByTestId`, replace `waitForTimeout` with a web-first assertion or `waitForResponse`/`waitForLoadState`, update assertions that reference stale copy/markup.
4. Once the suite is green (or all remaining reds are confirmed real regressions, tracked separately), open `coverage-gap-plan.md`. For each unchecked item:
   - Write the described test in the file/location it references.
   - Run it in isolation: `npx playwright test <file> -g "<test name>"`.
   - Confirm the new test actually exercises the previously-missing line(s) — not just that it passes, but that it fails if you temporarily revert the source change (a test that passes regardless of the implementation isn't testing anything).
   - Check the item off in `coverage-gap-plan.md`.
5. Re-run coverage and the gap script to confirm the gap actually shrank: `npx c8 --reporter=json npx playwright test`, then `node ../playwright-coverage-gap-analysis-plan/scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json`. This is `playwright-coverage-gap-analysis-plan`'s own script — don't hand-count lines.
6. Report before/after gap counts (e.g. "6 gaps -> 1 gap, remaining item is a deliberately-deferred error path") rather than just "done."

## Common Mistakes

- Adding `waitForTimeout` to silence a flaky test instead of fixing the actual race condition — it usually still fails intermittently under load, just less often, and hides the real timing bug.
- Writing a test that reaches the previously-uncovered line but asserts something trivially true (`expect(true).toBe(true)`, or asserting on a value that doesn't depend on the code path being tested) — it makes the coverage tool happy without verifying real behavior.
- Editing a test's assertion to match a regressed value instead of flagging the regression — this converts a real bug into "expected behavior" with no record it happened.
- Declaring the gap "fixed" without re-running `diff-coverage-gaps.js` — a test can exist and still not cover the flagged line if it takes a different branch than expected.
