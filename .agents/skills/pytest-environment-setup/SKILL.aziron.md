---
name: pytest-environment-setup
description: Use when a machine needs a Python test environment with pytest and coverage tooling before running unit tests
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: aziron
---

# Pytest Environment Setup (Aziron)

## Overview

Creates an isolated Python virtual environment on this machine and installs `pytest` plus `pytest-cov` so subsequent unit-test and coverage workflows (test authoring, coverage-gap analysis, fixing broken tests) have a working test runner to call. `aziron skill install pytest-environment-setup` already ran the `binary:python3` precheck below before this skill was deployed — this document is what to do next.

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

The `pytest` prerequisite is expected to warn on a fresh machine — that's normal, not a blocker; this skill's workflow is exactly what resolves it.

## Workflow

1. If the `pytest` warning fired during install, that's expected — this skill's job is to resolve it, not to have found it already satisfied.
2. Create the virtual environment: `python3 -m venv .venv`, then activate it (`source .venv/bin/activate` on Linux/macOS, `.venv\Scripts\activate` on Windows).
3. Install test tooling: `pip install -r requirements.txt` if the project has one, otherwise `pip install pytest pytest-cov` directly.
4. Verify: `pytest --version` and `pip show pytest-cov` — both should now succeed inside the activated venv.
5. Pin what was installed: `pip freeze > requirements.txt` so the next install of this skill on another machine converges on the same versions.
6. Confirm collection works before running anything: `python3 -m pytest --collect-only -q`.

## Common Mistakes

- Treating the warn-severity `pytest` check as an install failure — it's expected to be unmet before this workflow runs; only the `python3` block check should stop the install.
- Installing pytest into the system/global Python instead of `.venv` — breaks isolation the next time a different project needs a different pytest version.
- Skipping `pip freeze > requirements.txt` — the next machine re-derives different, unpinned versions and coverage/test behavior silently drifts.
