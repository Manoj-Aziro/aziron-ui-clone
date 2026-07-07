---
name: pytest-environment-setup
description: Use when a machine needs a Python test environment with pytest and coverage tooling before running unit tests
category: qa-automation-pytest
kit: qa-automation-pytest
role: QA Automation Engineer (Pytest)
provider: copilot
---

# Pytest Environment Setup (GitHub Copilot)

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

Run commands through the VS Code integrated terminal (Copilot's "Run in Terminal" tool), keeping to the same terminal instance across steps so an activated venv stays in effect for later commands in this session.

1. Create the virtual environment: `python3 -m venv .venv`.
2. Activate it in that terminal: `source .venv/bin/activate` (Linux/macOS) or `.venv\Scripts\activate` (Windows). Confirm the prompt now shows `(.venv)` before continuing — if Copilot opens a fresh terminal for a later step, the activation from this one will not carry over and must be repeated (or use `.venv/bin/pip`/`.venv/bin/pytest` by path instead).
3. Install test tooling: `pip install -r requirements.txt` if the project has one, otherwise `pip install pytest pytest-cov`.
4. Verify: `pytest --version` and `pip show pytest-cov`.
5. Pin what was installed: `pip freeze > requirements.txt`.
6. Confirm collection works: `python3 -m pytest --collect-only -q`.

## Common Mistakes

- Assuming venv activation carries over if Copilot runs a later step in a new terminal panel instead of the one where `.venv` was activated — check the prompt or use `.venv/bin/...` paths directly to be safe.
- Installing pytest into the system/global Python instead of `.venv` — breaks isolation the next time a different project needs a different pytest version.
- Skipping `pip freeze > requirements.txt` — the next machine re-derives different, unpinned versions and coverage/test behavior silently drifts.
