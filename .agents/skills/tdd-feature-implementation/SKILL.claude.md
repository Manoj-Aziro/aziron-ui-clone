---
name: tdd-feature-implementation
description: Use when implementing a new feature or bugfix that has no tests yet
category: developer
kit: developer
role: Developer
provider: claude
---

# TDD Feature Implementation (Claude Code)

## Overview

Implements a new feature or bugfix using red-green-refactor: write a failing test that encodes the desired behavior first, write the minimum code to pass it, then refactor with the safety net of a passing suite.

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

`git` blocks. `node-runtime` only warns and is illustrative — identify and use the project's real test command instead of assuming npm.

## Workflow

Use Read to check for existing tests, Write/Edit to create the test and implementation files, and Bash to actually run the test runner at every red/green/refactor checkpoint — never claim a test passes or fails without having run it via Bash.

1. Use Read/Grep to confirm there's no existing test covering the target behavior.
2. Write one focused failing test via Write/Edit that encodes the next behavior (red).
3. Run just that test via Bash (e.g. `npm test -- <pattern>`, `pytest path::test_name`, `go test ./pkg/... -run TestName` — match whatever the project actually uses) and confirm it fails for the expected reason, not a setup error.
4. Write the minimum implementation code via Edit needed to make that one test pass (green) — resist adding behavior the current test doesn't require.
5. Run the full test suite via Bash, not just the new test, to confirm no regressions.
6. Refactor implementation and/or test for clarity now that behavior is locked in; re-run the suite via Bash after each refactor.
7. Repeat steps 2-6 for the next behavior/edge case until fully covered.
8. Run lint/typecheck alongside the final test pass via Bash before reporting the task done.

## Common Mistakes

- Writing the implementation first and a test after — the test then just confirms whatever the code already does.
- Claiming a test is "red" or "green" from reading the code instead of actually running it via Bash — always execute the command and read the real output.
- Writing one large test covering the whole feature instead of one focused test per behavior.
- Treating "the new test passes" as done without re-running the full suite via Bash.
- Over-implementing beyond what the current failing test actually requires, then reporting untested code paths as "done."
