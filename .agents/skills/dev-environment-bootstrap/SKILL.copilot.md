---
name: dev-environment-bootstrap
description: Use when setting up a freshly cloned repo for local development, before writing any code
category: developer
kit: developer
role: Developer
provider: copilot
---

# Dev Environment Bootstrap (GitHub Copilot)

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

`git` blocks install — there is no bootstrapping without it. The runtime check only warns, and uses Node.js purely as the worked example: swap it for whatever this repo's real toolchain is.

## Workflow

Run commands through the VS Code integrated terminal ("Run in Terminal"), confirming each command with the user before execution — several of these steps (installing a global runtime, writing `.env`) affect more than just this repo.

1. Verify git and repo state: `git --version`, `git status`.
2. Inspect the root-level manifest to detect the toolchain: `package.json`, `pyproject.toml`/`requirements.txt`, or `go.mod`.
3. Check for a pinned version file (`.nvmrc`, `.python-version`, the `go` directive in `go.mod`) and install/select that exact version rather than assuming the system default.
4. Worked example, Node + npm: `nvm use && npm ci` (not `npm install`).
5. Confirm `.editorconfig` exists at the repo root; recommend the user install the "EditorConfig for VS Code" extension if it isn't already active in their workspace.
6. If `.env.example` exists and `.env` does not, offer to create `.env` from it and fill only the non-secret defaults; ask the user to fill in anything sensitive (API keys, DB passwords, tokens) themselves rather than inventing placeholder values.
7. Run the project's bootstrap target if present (`npm run bootstrap`, `make setup`).
8. Install repo-managed git hooks if configured (`npm run prepare`, `pre-commit install`).
9. Run the test suite once (`npm test` or the project's real runner) in the terminal to confirm the environment actually works before reporting the bootstrap as done.

## Common Mistakes

- Overwriting an existing `.env` with `.env.example`'s contents without checking first — it may already hold secrets the user configured.
- Running `npm install` instead of `npm ci` on first clone — silently rewrites the lockfile instead of installing exactly what's pinned.
- Ignoring `.nvmrc`/`.python-version`/`go.mod`'s pinned version and using whatever runtime is already active — leads to "works on my machine" bugs that only surface in CI.
- Skipping git hook installation — the first commit goes out without the lint/format checks the rest of the team relies on.
- Reporting the bootstrap as complete without actually running the test suite in the terminal — a setup problem should surface now, not on the first real code change.
