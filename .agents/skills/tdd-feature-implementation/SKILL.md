---
name: tdd-feature-implementation
description: Use when implementing a new feature or bugfix that has no tests yet
category: developer
kit: developer
role: Developer
---

# TDD Feature Implementation

## Overview

Implements a new feature or bugfix using red-green-refactor: write a failing test that encodes the desired behavior first, write the minimum code to pass it, then refactor with the safety net of a passing suite — so the implementation is proven correct by a test instead of by inspection.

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

`git` blocks — committing red/green/refactor steps separately relies on it. The runtime check only warns and is illustrative: the real check should match the project's actual test runner (`npm test`, `pytest`, `go test`, etc.), since that varies per repo.

## Workflow

1. Confirm there's no existing test covering the target behavior: search the test directory for related file/function names before writing anything new.
2. Write one focused failing test that encodes the next behavior (red) — pick whichever runner the project actually uses, e.g. `npm test -- <test-file-pattern>`, `pytest path/to/test_file.py::test_name`, or `go test ./pkg/... -run TestName`.
3. Run just that test and confirm it fails for the expected reason (assertion failure on missing behavior) — not a setup error like a syntax error or bad import. A red test failing for the wrong reason isn't validating anything yet.
4. Write the minimum implementation code needed to make that one test pass (green) — resist adding behavior the current test doesn't require.
5. Run the full test suite, not just the new test, to confirm no regressions: `npm test` (or the project's real runner).
6. Refactor the implementation and/or test for clarity now that the behavior is locked in by a passing test; re-run the suite after each refactor.
7. Repeat steps 2-6 for the next behavior or edge case (happy path, boundary conditions, error paths) until the feature/bugfix is fully covered.
8. Run the project's lint/typecheck alongside the final test pass before committing: e.g. `npm run lint && npm run typecheck && npm test`.

## Common Mistakes

- Writing the implementation first and a test after — the test then just confirms whatever the code already does, rather than proving it does what it should.
- Skipping the "confirm it fails for the right reason" step — a test broken from the start (e.g. a typo in the assertion) will "pass" forever without testing anything.
- Writing one large test covering the whole feature instead of one focused test per behavior — a single failure gives no signal about which specific behavior broke.
- Treating "the new test passes" as done without re-running the full suite — introduces regressions elsewhere that the new test can't see.
- Over-implementing beyond what the current failing test actually requires ("just in case") — reintroduces the untested code paths TDD is meant to prevent.
