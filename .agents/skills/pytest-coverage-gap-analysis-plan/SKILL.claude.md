---
name: pytest-coverage-gap-analysis-plan
description: Use when a pull request adds or changes Python code and it is unclear whether pytest coverage on that new code is adequate, before deciding what tests to write next
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: claude
---

# Pytest Coverage Gap Analysis & Plan (Claude Code)

## Overview

Runs the existing pytest suite with coverage, diffs the current branch against its PR base to isolate newly added/changed Python lines, and produces a written gap-coverage plan mapping uncovered lines/functions to concrete test cases. This skill is read-only analysis — it does not edit source or test files. Use `pytest-fix-coverage-and-broken-tests` (or the `pytest-coverage-gap-analysis-plan` subagent's fix counterpart) to act on the plan.

## When to Use

- A PR adds new Python functions/branches and reviewers want a concrete list of what's untested before approving.
- CI coverage dropped and someone needs specifics, not just a percentage.
- Before starting `pytest-fix-coverage-and-broken-tests`, to have a plan to execute against.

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

Use the Bash tool to run pytest and the shared script below; use Read only to spot-check `coverage-gap-plan.md` afterward — never use Write/Edit to touch source or test files in this skill.

1. Identify the PR's base ref: `git merge-base HEAD origin/main` (substitute the actual base branch if not `main`).
2. Run the suite with coverage: `python3 -m pytest --cov=<package> --cov-branch --cov-report=term-missing --cov-report=json:coverage.json`.
3. Run the shared script to compute the actual gap and emit the plan: `python3 scripts/diff_coverage_gaps.py <base_ref> coverage.json > coverage-gap-plan.md`. It diffs the PR against `<base_ref>` itself, intersects the changed lines with `coverage.json`'s `missing_lines`, and attributes each gap to its enclosing function via `ast` — pre-existing untested code the PR didn't touch is automatically excluded. See `scripts/diff_coverage_gaps.py` for the full logic; don't reimplement its cross-referencing by hand.
4. Read the generated `coverage-gap-plan.md` back and report a short summary to the user — do not proceed to edit test files in this skill; that's `pytest-fix-coverage-and-broken-tests`.

## Common Mistakes

- Passing the wrong `<base_ref>` (e.g. `HEAD` instead of the PR's actual base) — the script will report zero or the wrong gaps.
- Skipping `--cov-branch` when running pytest — `coverage.json` then has no branch-miss data, so gaps inside a new `if`/`else` branch become invisible to the script.
- Treating the whole-repo coverage % from the `term-missing` terminal output as the deliverable — the actionable output is `coverage-gap-plan.md`.
- Drifting into fixing tests mid-analysis — this skill's output is a plan, not code changes.
