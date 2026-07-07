---
name: pytest-environment-setup
description: Use when a machine needs a Python test environment with pytest and coverage tooling before running unit tests
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
---

# Pytest Environment Setup

## Overview

Creates an isolated Python virtual environment on this machine and installs `pytest` plus `pytest-cov` so subsequent unit-test and coverage workflows (test authoring, coverage-gap analysis, fixing broken tests) have a working test runner to call.

## When to Use

- A fresh machine, container, or CI runner needs to run a Python project's pytest suite for the first time.
- `pytest --version` (or `python3 -m pytest --version`) fails because pytest isn't installed yet.
- Working in a fresh clone with no `.venv` and no test tooling installed.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "python3",
      "label": "Python 3 installed",
      "check": {"kind": "binary", "value": "python3"},
      "severity": "block",
      "install": "https://www.python.org/downloads/",
      "docs": "https://docs.python.org/3/using/index.html"
    },
    {
      "id": "pytest",
      "label": "pytest available in the project environment",
      "check": {"kind": "command", "argv": ["python3", "-m", "pytest", "--version"]},
      "severity": "warn",
      "docs": "https://docs.pytest.org/en/stable/getting-started.html",
      "setup": [
        {"id": "install-pytest", "label": "Install pytest and pytest-cov", "kind": "command", "argv": ["pip", "install", "pytest", "pytest-cov"]}
      ]
    }
  ]
}
```

The `python3` prerequisite blocks — nothing else in this skill works without an interpreter. The `pytest` check only warns: this skill's own workflow is what installs pytest, so it's expected to be missing on a fresh machine, not a hard failure.

## Workflow

1. Create an isolated virtual environment in the project root: `python3 -m venv .venv`.
2. Activate it: `source .venv/bin/activate` (Linux/macOS) or `.venv\Scripts\activate` (Windows). Everything installed from here on stays local to `.venv` instead of the system Python.
3. Install test tooling:
   - If the project already has a `requirements.txt` (or `requirements-dev.txt`): `pip install -r requirements.txt`.
   - Otherwise, install the minimum needed directly: `pip install pytest pytest-cov`.
4. Verify the install: `pytest --version` (or `python3 -m pytest --version` if the venv's `bin/` isn't first on `PATH` yet) — expect a pytest version line, and confirm the coverage plugin is present with `pip show pytest-cov`.
5. Record what was installed so the next person or machine reproduces the same versions: `pip freeze > requirements.txt` (or append to an existing `requirements-dev.txt`).
6. Confirm the suite can at least collect tests without running anything yet: `python3 -m pytest --collect-only -q`.

## Common Mistakes

- Installing pytest into the system/global Python instead of a venv — works today, breaks the next project that needs a different pytest or plugin version.
- Forgetting to activate `.venv` before `pip install`, so packages land in the wrong interpreter and `pytest --version` still fails afterward.
- Skipping `pip freeze > requirements.txt` (or equivalent) — the next machine re-derives a different, unpinned set of versions and coverage/test behavior silently drifts.
