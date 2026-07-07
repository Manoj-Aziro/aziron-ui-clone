---
name: pytest-test-authoring
description: Use when writing new pytest unit tests for Python code
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
---

# Pytest Test Authoring

## Overview

Writes new pytest unit tests that pytest actually discovers and runs, using fixtures for setup/teardown, `@pytest.mark.parametrize` for table-driven cases, and mocks at the right boundary so tests stay deterministic and fast.

## When to Use

- New Python functions/classes were added or changed and need unit test coverage.
- An existing test file needs more cases (edge cases, error paths) added alongside the happy path.
- A reviewer asks for tests before merging a PR, or a coverage-gap plan lists specific lines/functions that need a test case.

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
      "label": "git installed (for locating the code under test and its history)",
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
    }
  ]
}
```

All three block: without an interpreter, git, or pytest itself, there is no way to write or run a test case in this workflow.

## Workflow

1. Name test files, functions, and classes so pytest's default discovery actually picks them up: files `test_*.py` or `*_test.py`, functions `test_*`, classes `Test*` with no `__init__` method. Anything outside this pattern is silently never collected.
2. Use fixtures (`@pytest.fixture`) for setup/teardown instead of duplicating setup code in every test. Put fixtures shared across multiple test files in a `conftest.py` at the appropriate directory level so pytest auto-injects them without an explicit import.
3. Give a fixture teardown behavior with `yield`: code before `yield` is setup, code after `yield` is teardown that still runs even if the test itself fails.
4. Use `@pytest.mark.parametrize` for table-driven cases — multiple input/expected-output pairs exercised by one test function — instead of copy-pasting near-identical test functions.
5. Mock external boundaries (network calls, filesystem, subprocess, wall-clock time) with `unittest.mock.patch`/`MagicMock`, or the `mocker` fixture from `pytest-mock`, so tests are deterministic and don't depend on real services. Mock the boundary, not the logic under test.
6. Keep one assertion concept per test. A test asserting several unrelated things only tells you "something broke," not what — split unrelated concerns into separate, focused test functions.
7. Run the new/changed tests to confirm they pass and actually exercise the intended code: `python3 -m pytest path/to/test_file.py -v`.

## Common Mistakes

- Naming a test file or function outside pytest's discovery pattern (e.g. `check_foo.py`, `verify_bar()`) — pytest never collects it, so it silently "passes" by never running at all.
- Over-mocking so the test only verifies a mock was called, not that the real behavior under test is correct — mock the boundary (I/O, network, time), never the function/logic actually being tested.
- Cramming multiple unrelated assertions into one test function — a failure only says "this test broke," not which behavior regressed; one assertion concept per test keeps failures diagnostic.
- Forgetting `@pytest.mark.parametrize` and instead hand-copying a test three times with one changed literal — the duplication drifts out of sync the next time the behavior changes.
