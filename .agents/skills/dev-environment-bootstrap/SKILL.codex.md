---
name: dev-environment-bootstrap
description: Use when setting up a freshly cloned repo for local development, before writing any code
category: developer
kit: developer
role: Developer
provider: codex
---

# Dev Environment Bootstrap (Codex CLI)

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

Run commands through Codex's sandboxed shell exec tool. Installing a global runtime (`nvm install`, `brew install node`) or downloading dependencies may need network egress or write access outside the sandbox — if a command fails for that reason, tell the user the exact command to run themselves outside the sandbox rather than retrying blindly.

1. Verify git and repo state: `git --version`, `git status`.
2. Inspect the root-level manifest to detect the toolchain: `package.json`, `pyproject.toml`/`requirements.txt`, or `go.mod`.
3. Check for a pinned version file (`.nvmrc`, `.python-version`, the `go` directive in `go.mod`) and install/select that exact version rather than assuming the sandbox's default.
4. Worked example, Node + npm: `nvm use && npm ci` (not `npm install`).
5. Confirm `.editorconfig` exists at the repo root — there's nothing to execute for it; it's read by the user's own editor outside the sandbox.
6. If `.env.example` exists and `.env` does not, create `.env` from it and fill only the non-secret defaults. Never fabricate values for anything sensitive (API keys, DB passwords, tokens) — tell the user which keys are still missing.
7. Run the project's bootstrap target if present (`npm run bootstrap`, `make setup`).
8. Install repo-managed git hooks if configured (`npm run prepare`, `pre-commit install`).
9. Run the test suite once (`npm test` or the project's real runner) to confirm the environment actually works before reporting the bootstrap as done.

## Common Mistakes

- Retrying a failed global install (`nvm install`, `brew install`) repeatedly inside the sandbox instead of recognizing it needs network/write access the sandbox doesn't grant, and escalating to the user.
- Running `npm install` instead of `npm ci` on first clone — silently rewrites the lockfile instead of installing exactly what's pinned.
- Ignoring `.nvmrc`/`.python-version`/`go.mod`'s pinned version and using whatever runtime is already on the sandbox image — leads to "works on my machine" bugs that only surface in CI.
- Skipping git hook installation — the first commit goes out without the lint/format checks the rest of the team relies on.
- Reporting the bootstrap as complete without actually executing the test suite — a setup problem should surface now, not on the first real code change.
