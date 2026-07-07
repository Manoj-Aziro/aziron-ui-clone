---
name: dev-environment-bootstrap
description: Use when setting up a freshly cloned repo for local development, before writing any code
category: developer
kit: developer
role: Developer
provider: aziron
---

# Dev Environment Bootstrap (Aziron)

## Overview

Gets a freshly cloned repository into a state where the language toolchain, dependencies, and local tooling (editor config, git hooks, env vars) all match what the project expects, before any code gets written or a test gets run. `aziron skill install dev-environment-bootstrap` already ran the `git`/`node-runtime` prechecks below before this skill was deployed — this document is what to do next.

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

The `git` prerequisite blocks install entirely — there is no bootstrapping without it. `node-runtime` only warns and is a stand-in: the real check should match this repo's actual toolchain (`python3`, `go`, `java`, ...), so a warning here means "confirm the right runtime yourself," not a hard failure.

## Workflow

1. If the `node-runtime` (or project-equivalent) prerequisite warned during install, install/select the pinned runtime version for this repo before continuing — see the version-file list in step 3.
2. Confirm git is available and the repo is actually cloned: `git --version`, `git status`.
3. Detect the project's language/toolchain from its root-level manifest: `package.json` (Node), `pyproject.toml`/`requirements.txt` (Python), `go.mod` (Go), etc.
4. Match the pinned runtime version rather than whatever is already on the machine: `.nvmrc`/`.node-version` (`nvm install && nvm use`), `.python-version` (`pyenv install && pyenv local`), the `go` directive in `go.mod`.
5. Worked example, Node + npm: `nvm use`, then `npm ci` (not `npm install`).
6. Match `.editorconfig` in your editor; VS Code needs the "EditorConfig for VS Code" extension installed once per machine.
7. If `.env.example` exists, `cp .env.example .env` and fill only non-secret defaults; source real secrets from the team's secret store, never invent them.
8. Run the project's own bootstrap target if present (`npm run bootstrap`, `make setup`).
9. Install repo-managed git hooks if configured: `npm run prepare` or `pre-commit install`.
10. Verify end-to-end by running the test suite once (`npm test` or the project's real runner). For CI runners installing this skill non-interactively, treat a clean baseline test run — not just prerequisite checks passing — as the actual "bootstrap succeeded" signal.

## Common Mistakes

- Treating the `warn`-severity runtime check as "handled" just because install completed — a warning means the skill installed, not that the correct runtime is actually selected yet.
- Running `npm install` instead of `npm ci` on first clone — silently rewrites the lockfile with newer transitive versions instead of installing exactly what's pinned, masking version drift.
- Ignoring `.nvmrc`/`.python-version`/`go.mod`'s pinned version and using whatever runtime already happens to be on the machine — leads to "works on my machine" bugs that only surface in CI.
- Skipping git hook installation (`pre-commit install`, `npm run prepare`) — the first commit goes out without the lint/format checks the rest of the team relies on.
- Declaring the environment "ready" without ever running the test suite — the first real code change becomes the first thing that surfaces a broken setup.
