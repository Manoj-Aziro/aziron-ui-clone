---
name: pytest-fix-coverage-and-broken-tests
description: Use when a PR has failing pytest tests or an existing pytest coverage-gap plan that needs implementing
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: aziron
---

# Pytest Fix Coverage & Broken Tests (Aziron)

## Overview

Triages currently failing pytest tests (deciding whether the test itself is stale or a real product bug is being exposed) and implements the checklist from a coverage-gap plan by writing the missing test cases, then re-verifies both with pytest and the shared gap script. This skill pairs with `pytest-coverage-gap-analysis-plan`, which only produces a plan (`coverage-gap-plan.md`) — it never edits source or test files; this skill is the one that acts on that plan. `aziron skill install pytest-fix-coverage-and-broken-tests` already verified the prerequisites below before this skill was deployed.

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

1. Run `python3 -m pytest` to find currently failing tests. For each failure, determine whether the **test** is stale/wrong (fix the test) or whether it is exposing a real product bug — flag real regressions rather than silently rewriting the test to make them disappear.
2. Read `coverage-gap-plan.md` from the project root. If it doesn't exist, install/run `pytest-coverage-gap-analysis-plan` first to produce it, then come back to this skill.
3. For each unchecked item in the plan's checklist, write the described test case, run it, and confirm it both passes **and** actually exercises the previously-missing line/branch — not a trivially-true assertion that happens to pass without touching the target code path.
4. Re-run coverage and the shared gap script to confirm the gap list shrank or emptied: `python3 -m pytest --cov=<package> --cov-branch --cov-report=json:coverage.json`, then `python3 ../pytest-coverage-gap-analysis-plan/scripts/diff_coverage_gaps.py <base_ref> coverage.json` (path relative to this skill's installed directory, alongside the sibling `pytest-coverage-gap-analysis-plan` skill).
5. Report the before/after gap count plus a summary of fixed vs. flagged-as-real-bug failing tests.

## Common Mistakes

- Rewriting or deleting a failing test to make it pass instead of understanding why it failed — hides a real regression instead of catching it.
- Writing a test that executes the previously-uncovered line but with an assertion that can never fail — produces false confidence: the line shows covered, but nothing is actually verified.
- Not re-running `diff_coverage_gaps.py` after adding tests — without it, there's no confirmation the new tests actually closed the gaps the plan identified.
- Skipping the plan and guessing what to test instead of reading `coverage-gap-plan.md`'s actual checklist.
