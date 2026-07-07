---
name: pytest-environment-setup
description: Use when a machine needs a Python test environment with pytest and coverage tooling before running unit tests
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: claude
---

# Pytest Environment Setup (Claude Code)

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

## Workflow

Use the Bash tool for every step below. The working directory persists between Bash calls, but shell state (including an activated venv) does not — either chain related commands together with `&&` in one call, or invoke the venv's binaries by path (`.venv/bin/pip`, `.venv/bin/pytest`) in later calls instead of relying on a prior `source .venv/bin/activate` still being in effect.

1. Create the virtual environment: `python3 -m venv .venv`.
2. Install test tooling in the same call as the venv creation, or by invoking the venv's `pip` directly in a later call: `.venv/bin/pip install -r requirements.txt` if the project has one, otherwise `.venv/bin/pip install pytest pytest-cov`.
3. Verify: `.venv/bin/pytest --version` and `.venv/bin/pip show pytest-cov`.
4. Pin what was installed: `.venv/bin/pip freeze > requirements.txt`.
5. Confirm collection works: `.venv/bin/python3 -m pytest --collect-only -q`.
6. Tell the user the venv is at `.venv` and that they should `source .venv/bin/activate` in their own interactive shell if they want it active there — don't claim the venv is "activated" globally, since only this tool's own subsequent Bash invocations (via explicit `.venv/bin/...` paths) are affected.

## Common Mistakes

- Running `source .venv/bin/activate` in one Bash call and assuming `pip`/`pytest` in the next call resolve inside the venv — they won't, because shell state doesn't persist across Bash tool calls; use `.venv/bin/pip`/`.venv/bin/pytest` explicitly instead.
- Installing pytest into the system/global Python instead of `.venv` — breaks isolation the next time a different project needs a different pytest version.
- Skipping `pip freeze > requirements.txt` — the next machine re-derives different, unpinned versions and coverage/test behavior silently drifts.
