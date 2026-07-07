---
name: dev-environment-bootstrap
description: Use when setting up a freshly cloned repo for local development, before writing any code
category: developer
kit: developer
role: Developer
provider: claude
---

# Dev Environment Bootstrap (Claude Code)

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

Use the Bash tool for every command below. Use Read to inspect `package.json`, `pyproject.toml`/`requirements.txt`, or `go.mod` and detect the toolchain. Use Write only to create `.env` from `.env.example`, and only when `.env` does not already exist — never overwrite an existing `.env`.

1. Verify git and repo state: `git --version`, `git status`.
2. Read the root-level manifest to detect the toolchain: `package.json`, `pyproject.toml`/`requirements.txt`, or `go.mod`.
3. Check for a pinned version file (`.nvmrc`, `.python-version`, the `go` directive in `go.mod`) and install/select that exact version via Bash rather than assuming the system default — e.g. `nvm install && nvm use`.
4. Worked example, Node + npm: `nvm use && npm ci` (not `npm install`).
5. Confirm `.editorconfig` exists at the repo root; there is nothing to run for it — it's read directly by the user's editor, so just verify it's present and leave it alone.
6. If `.env.example` exists and `.env` does not, create `.env` from it via Write and fill only the non-secret defaults. **Stop and ask the user** for anything sensitive (API keys, DB passwords, tokens) rather than inventing placeholder values that look real.
7. Run the project's bootstrap target if present (`npm run bootstrap`, `make setup`).
8. Install repo-managed git hooks if configured (`npm run prepare`, `pre-commit install`).
9. Run the test suite once (`npm test` or the project's real runner) to confirm the environment actually works before reporting the bootstrap as done.

## Common Mistakes

- Overwriting an existing `.env` with `.env.example`'s contents via Write — always check whether `.env` already exists first, since it may hold secrets the user already configured.
- Running `npm install` instead of `npm ci` on first clone — silently rewrites the lockfile instead of installing exactly what's pinned.
- Ignoring `.nvmrc`/`.python-version`/`go.mod`'s pinned version and using whatever runtime is already active in the shell — leads to "works on my machine" bugs that only surface in CI.
- Skipping git hook installation — the first commit goes out without the lint/format checks the rest of the team relies on.
- Reporting the bootstrap as complete without actually running the test suite via Bash — a setup problem should surface now, not on the first real code change.
