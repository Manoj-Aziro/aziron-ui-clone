---
name: pytest-fix-coverage-and-broken-tests
description: Use when a PR has failing pytest tests or an existing pytest coverage-gap plan that needs implementing
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
---

# Pytest Fix Coverage & Broken Tests

## Overview

Triages currently failing pytest tests (deciding whether the test itself is stale or a real product bug is being exposed) and implements the checklist from a coverage-gap plan by writing the missing test cases, then re-verifies both with pytest and the shared gap script. This skill pairs with `pytest-coverage-gap-analysis-plan`, which only produces a plan (`coverage-gap-plan.md`) — it never edits source or test files; this skill is the one that acts on that plan.

## When to Use

- `python3 -m pytest` has failing tests on a PR/branch and someone needs to fix them (or flag that they're exposing a real bug).
- A `coverage-gap-plan.md` already exists (from `pytest-coverage-gap-analysis-plan`) and its checklist items need to become actual passing tests.
- Before merging, to confirm the coverage gaps a plan identified have actually shrunk or emptied.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "python3",
      "label": "Python 3 installed",
      "check": {"kind": "binary", "value": "python3"},
      "severity": "block",
      "docs": "https://www.python.org/downloads/"
    },
    {
      "id": "git",
      "label": "git installed (for diffing the PR against its base branch)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block"
    },
    {
      "id": "pytest",
      "label": "pytest available in the project environment",
      "check": {"kind": "command", "argv": ["python3", "-m", "pytest", "--version"]},
      "severity": "block",
      "docs": "https://docs.pytest.org/en/stable/getting-started.html",
      "setup": [
        {"id": "install-pytest", "label": "Install pytest and pytest-cov", "kind": "command", "argv": ["pip", "install", "pytest", "pytest-cov"]}
      ]
    },
    {
      "id": "pytest-cov",
      "label": "pytest-cov plugin available",
      "check": {"kind": "command", "argv": ["python3", "-c", "import pytest_cov"]},
      "severity": "block",
      "setup": [
        {"id": "install-pytest-cov", "label": "Install pytest-cov", "kind": "command", "argv": ["pip", "install", "pytest-cov"]}
      ]
    }
  ]
}
```

Same environment as `pytest-coverage-gap-analysis-plan`: all four block, since this skill both runs the suite and re-runs the coverage-gap script to confirm its own fixes worked.

## Workflow

1. Run `python3 -m pytest` to find currently failing tests. For each failure, determine whether the **test** is stale/wrong (fix the test) or whether it is exposing a real product bug — if it's a real regression, flag it and fix the underlying code (or escalate), don't silently rewrite the test to make it pass and hide the regression.
2. Read `coverage-gap-plan.md` from the project root (produced by `pytest-coverage-gap-analysis-plan`). If it doesn't exist, note that `pytest-coverage-gap-analysis-plan` should run first to produce it, and stop.
3. For each unchecked item in the plan's checklist, write the described test case, run it, and confirm it both passes **and** actually exercises the previously-missing line/branch — not just a trivially-true assertion that happens to pass while never touching the target code path.
4. Re-run coverage and the shared gap script to confirm the gap list shrank or emptied: `python3 -m pytest --cov=<package> --cov-branch --cov-report=json:coverage.json`, then `python3 ../pytest-coverage-gap-analysis-plan/scripts/diff_coverage_gaps.py <base_ref> coverage.json` (path relative to this skill's installed directory, alongside the sibling `pytest-coverage-gap-analysis-plan` skill — see that skill's `scripts/diff_coverage_gaps.py` for the full logic; don't reimplement it).
5. Report the before/after gap count (e.g. "6 gaps → 0 gaps" or "6 gaps → 2 gaps, remaining items need X") plus a summary of any failing tests that were fixed vs. flagged as real bugs.

## Common Mistakes

- Rewriting or deleting a failing test to make it pass instead of understanding why it failed — if the test was correct and the code regressed, "fixing" the test hides the bug instead of catching it.
- Writing a test that executes the previously-uncovered line but with an assertion that can never fail (e.g. `assert result is not None` on a function that never returns `None`) — this produces false confidence: the line shows covered, but nothing is actually verified.
- Not re-running `diff_coverage_gaps.py` after adding tests — without it, there's no confirmation the new tests actually closed the gaps the plan identified, only that they pass.
- Skipping step 2 and guessing what to test instead of reading the actual `coverage-gap-plan.md` checklist — reintroduces the manual cross-referencing that plan was written to avoid.
