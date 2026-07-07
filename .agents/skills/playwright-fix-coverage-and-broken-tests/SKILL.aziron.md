---
name: playwright-fix-coverage-and-broken-tests
description: Use when a PR has failing Playwright tests or an existing coverage-gap plan that needs implementing
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: aziron
---

# Playwright Fix Coverage & Broken Tests (Aziron)

## Overview

Fixes failing Playwright tests and implements a `coverage-gap-plan.md` produced by `playwright-coverage-gap-analysis-plan` — the FIX counterpart to that skill. Distinguishes flaky/stale tests (fix the test) from real regressions (flag, don't hide), writes the tests described in the gap plan, and re-runs the coverage diff to confirm the gap actually shrank rather than assuming a new test file did the job. `aziron skill install playwright-fix-coverage-and-broken-tests` already verified the prerequisites below before this skill was deployed.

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

Both prerequisites block. This skill assumes a working Playwright install and an existing `coverage-gap-plan.md`; run `playwright-environment-setup` and `playwright-coverage-gap-analysis-plan` first if either is missing.

## Workflow

1. Run the suite to see current state: `npx playwright test --reporter=list`. Read every failure's actual error/trace, not just the pass/fail count.
2. Classify each failure: **flaky/stale test** (selector renamed, timing assertion, stale copy) — fix the test; **real regression** (the test correctly asserts intended behavior and the app now violates it) — flag it, don't edit the test to make it pass.
3. Fix flaky/stale tests using `playwright-test-authoring`'s conventions: role/test-id locators over brittle CSS, web-first assertions over `waitForTimeout`.
4. Once the suite is green (or remaining reds are confirmed real regressions), work through `coverage-gap-plan.md`: write each described test, run it in isolation (`npx playwright test <file> -g "<test name>"`), and confirm it actually exercises the previously-missing line — a test that passes regardless of the implementation isn't testing anything. Check the item off.
5. Re-run coverage and the gap script from `playwright-coverage-gap-analysis-plan`: `npx c8 --reporter=json npx playwright test`, then `node ../playwright-coverage-gap-analysis-plan/scripts/diff-coverage-gaps.js <base_ref> coverage/coverage-final.json`. Don't hand-count lines.
6. Report before/after gap counts (e.g. "6 gaps -> 1 gap") to whoever is tracking the PR.

## Common Mistakes

- Adding `waitForTimeout` to silence a flaky test instead of fixing the actual race condition.
- Writing a test that reaches the previously-uncovered line but asserts something trivially true — it satisfies the coverage tool without verifying real behavior.
- Editing a test's assertion to match a regressed value instead of flagging the regression.
- Declaring the gap "fixed" without re-running `diff-coverage-gaps.js` to confirm it.
