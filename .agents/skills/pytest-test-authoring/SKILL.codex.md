---
name: pytest-test-authoring
description: Use when writing new pytest unit tests for Python code
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: codex
---

# Pytest Test Authoring (Codex CLI)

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

## Workflow

Use `grep`/`rg` via the shell exec tool (or Codex's file search) to locate the code under test and any existing test file/`conftest.py` for the module, `apply_patch` to author the test file, and shell exec to run pytest.

1. Search for the function/class under test and for an existing `test_*.py`/`*_test.py` covering the same module — match its existing fixture and naming conventions. Name new files/functions/classes so pytest discovers them: files `test_*.py` or `*_test.py`, functions `test_*`, classes `Test*` (no `__init__`).
2. Use fixtures (`@pytest.fixture`) for setup/teardown; check for a `conftest.py` in the directory tree first and reuse a shared fixture there instead of redefining it.
3. Give a fixture teardown behavior with `yield`: setup before, teardown after, so it runs even if the test fails.
4. Use `@pytest.mark.parametrize` for table-driven cases instead of writing near-identical test functions by hand.
5. Mock external boundaries (network, filesystem, subprocess, wall-clock time) with `unittest.mock.patch`/`MagicMock` or the `mocker` fixture from `pytest-mock` — mock the boundary, not the logic under test. Tests that would need real network access will fail under the sandbox's default network policy, which is itself a signal the mock boundary is wrong.
6. Keep one assertion concept per test function.
7. Run the new/changed tests via shell exec: `python3 -m pytest path/to/test_file.py -v`. If it fails for a reason unrelated to the behavior being verified, fix the test itself rather than loosening the assertion.

## Common Mistakes

- Writing a new test file without first checking existing conventions (fixture names, `conftest.py`, marker usage) — produces tests that are correct but inconsistent with the rest of the suite.
- Naming a test file or function outside pytest's discovery pattern — pytest never collects it, so it silently "passes" by never running.
- Over-mocking so the test only verifies a mock was called, not that the real behavior under test is correct.
- Cramming multiple unrelated assertions into one test function instead of splitting into focused tests.
