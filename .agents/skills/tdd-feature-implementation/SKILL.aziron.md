---
name: tdd-feature-implementation
description: Use when implementing a new feature or bugfix that has no tests yet
category: developer
kit: developer
role: Developer
provider: aziron
---

# TDD Feature Implementation (Aziron)

## Overview

Implements a new feature or bugfix using red-green-refactor: write a failing test that encodes the desired behavior first, write the minimum code to pass it, then refactor with the safety net of a passing suite. `aziron skill install tdd-feature-implementation` already ran the `git`/`node-runtime` prechecks below before this skill was deployed.

## When to Use

- Implementing a new feature or function that doesn't have a test covering it yet.
- Fixing a bug and there's no regression test that would have caught it.
- About to write implementation code and it's tempting to skip straight past the test.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "node-runtime",
      "label": "Node.js installed (example runtime/test-runner check — swap for the project's actual toolchain: python3+pytest, go test, etc.)",
      "check": {"kind": "binary", "value": "node"},
      "severity": "warn",
      "install": "https://nodejs.org/en/download",
      "docs": "https://nodejs.org/en/docs"
    }
  ]
}
```

`git` blocks install entirely. `node-runtime` only warns and is illustrative: swap it for the project's real test-runner toolchain before relying on the check.

## Workflow

1. If the `node-runtime` (or project-equivalent) prerequisite warned during install, confirm the actual test runner works (`npm test`, `pytest --version`, `go test ./...`) before starting.
2. Confirm there's no existing test covering the target behavior: search the test directory for related file/function names.
3. Write one focused failing test that encodes the next behavior (red), using whichever runner the project actually uses.
4. Run just that test and confirm it fails for the expected reason — not a setup error like a syntax error or bad import.
5. Write the minimum implementation code needed to make that one test pass (green) — resist adding behavior the current test doesn't require.
6. Run the full test suite, not just the new test, to confirm no regressions.
7. Refactor implementation and/or test for clarity now that behavior is locked in by a passing test; re-run the suite after each refactor.
8. Repeat steps 3-7 for the next behavior/edge case until the feature/bugfix is fully covered.
9. Run lint/typecheck alongside the final test pass before committing.

## Common Mistakes

- Writing the implementation first and a test after — the test then just confirms whatever the code already does.
- Skipping the "confirm it fails for the right reason" step — a test broken from the start will "pass" forever without testing anything.
- Writing one large test covering the whole feature instead of one focused test per behavior.
- Treating "the new test passes" as done without re-running the full suite.
- Over-implementing beyond what the current failing test actually requires.
