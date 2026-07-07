---
name: pytest-fix-coverage-and-broken-tests
description: Use when a PR has failing pytest tests or an existing pytest coverage-gap plan that needs implementing
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: codex
---

# Pytest Fix Coverage & Broken Tests (Codex CLI)

## Overview

Triages currently failing pytest tests (deciding whether the test itself is stale or a real product bug is being exposed) and implements the checklist from a coverage-gap plan by writing the missing test cases, then re-verifies both with pytest and the shared gap script. This skill pairs with `pytest-coverage-gap-analysis-plan`, which only produces a plan (`coverage-gap-plan.md`) and never edits source or test files — this skill is the one that acts on that plan.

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

## Workflow

Run pytest, coverage, and the shared script through Codex's sandboxed shell exec tool; use `apply_patch` to add or fix test files.

1. Run `python3 -m pytest` via shell exec to find currently failing tests. For each failure, inspect the test and the source it exercises, then decide: is the **test** stale/wrong (fix it with `apply_patch`), or is it exposing a real product bug? If it's a real regression, stop and flag it explicitly rather than patching the test to make the failure disappear.
2. Read `coverage-gap-plan.md` from the project root (produced by `pytest-coverage-gap-analysis-plan`). If it doesn't exist, report that `pytest-coverage-gap-analysis-plan` should run first, and stop rather than guessing what to test.
3. For each unchecked item in the plan's checklist, use `apply_patch` to write the described test case, run it via shell exec, and confirm it both passes **and** actually exercises the previously-missing line/branch — a test that executes the line but whose assertion can never fail is not a real test.
4. Re-run via shell exec: `python3 -m pytest --cov=<package> --cov-branch --cov-report=json:coverage.json`, then `python3 ../pytest-coverage-gap-analysis-plan/scripts/diff_coverage_gaps.py <base_ref> coverage.json` (path relative to this skill's installed directory, alongside the sibling `pytest-coverage-gap-analysis-plan` skill) to confirm the gap list shrank or emptied.
5. Report the before/after gap count and a summary of which tests were fixed vs. flagged as exposing a real bug.

## Common Mistakes

- Patching a failing test to make it pass without first understanding why it failed — if the code regressed and the test was correct, "fixing" the test hides the bug.
- Writing a test that executes the previously-uncovered line but with an assertion that can never fail — false confidence; always check the assertion actually constrains the result.
- Skipping the re-run of `diff_coverage_gaps.py` and just trusting that "the new test passed" means the gap closed.
- Guessing what to test instead of reading `coverage-gap-plan.md`'s actual checklist.
