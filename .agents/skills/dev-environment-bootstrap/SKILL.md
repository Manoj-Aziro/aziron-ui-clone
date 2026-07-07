---
name: dev-environment-bootstrap
description: Use when setting up a freshly cloned repo for local development, before writing any code
category: developer
kit: developer
role: Developer
---

# Dev Environment Bootstrap

## Overview

Gets a freshly cloned repository into a state where the language toolchain, dependencies, and local tooling (editor config, git hooks, env vars) all match what the project expects, before any code gets written or a test gets run.

## When to Use

- Cloning a repo for the first time on a new machine or inside a fresh container.
- `npm test` / `pytest` / `go test` (or the project's build) fails immediately with a missing-tool or missing-dependency error.
- Onboarding a new contributor who needs a working local setup before their first commit.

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
      "label": "Node.js installed (example runtime check — swap for whichever language toolchain the project actually uses: Python, Go, etc.)",
      "check": {"kind": "binary", "value": "node"},
      "severity": "warn",
      "install": "https://nodejs.org/en/download",
      "docs": "https://nodejs.org/en/docs",
      "setup": [
        {"id": "install-node", "label": "Install Node.js LTS (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "node"]}
      ]
    }
  ]
}
```

`git` blocks install — there is no bootstrapping without it. The runtime check only warns, and uses Node.js purely as the worked example: the same pattern (a `binary` check on the project's actual interpreter/compiler — `python3`, `go`, `java`, etc.) generalizes to any language, so treat `node` here as a placeholder to swap for whatever this specific repo needs.

## Workflow

1. Confirm git is available and the repo is actually cloned: `git --version`, `git status`.
2. Detect the project's language/toolchain from its root-level manifest: `package.json` (Node), `pyproject.toml`/`requirements.txt` (Python), `go.mod` (Go), etc.
3. Check for a pinned runtime version file and install/select that exact version rather than whatever happens to already be on the machine: `.nvmrc`/`.node-version` (Node — `nvm install && nvm use`), `.python-version` (Python — `pyenv install && pyenv local`), the `go` directive inside `go.mod` (Go).
4. Worked example, Node + npm: `nvm use`, then `npm ci` (not `npm install`) to install exactly what `package-lock.json` pins.
5. Match the project's `.editorconfig` in your editor — most editors (JetBrains, Vim, Sublime) read it natively; VS Code needs the "EditorConfig for VS Code" extension installed once per machine.
6. If the repo ships `.env.example`, copy it to `.env` (`cp .env.example .env`) and fill in only the non-secret defaults; source anything sensitive from the team's secret store — never invent placeholder secrets that look real.
7. Run the project's own bootstrap target if one exists (`npm run bootstrap`, `make setup`, `./scripts/bootstrap.sh`) — it usually chains the steps above plus anything project-specific.
8. Install repo-managed git hooks if configured (Husky, pre-commit): `npm run prepare` or `pre-commit install`.
9. Verify the environment end-to-end by actually running the test suite once: `npm test` (or the project's real runner) — a clean bootstrap should produce a clean (or known-baseline) test run, not a setup error.

## Common Mistakes

- Running `npm install` instead of `npm ci` on first clone — silently rewrites the lockfile with newer transitive versions instead of installing exactly what's pinned, masking version drift.
- Ignoring `.nvmrc`/`.python-version`/`go.mod`'s pinned version and using whatever runtime already happens to be on the machine — leads to "works on my machine" bugs that only surface in CI.
- Skipping git hook installation (`pre-commit install`, `npm run prepare`) — the first commit goes out without the lint/format checks the rest of the team relies on.
- Declaring the environment "ready" without ever running the test suite — the first real code change becomes the first thing that surfaces a broken setup.
- Copying `.env.example` to `.env`, filling in real secrets, and never checking that `.env` is actually in `.gitignore` before editing it.
