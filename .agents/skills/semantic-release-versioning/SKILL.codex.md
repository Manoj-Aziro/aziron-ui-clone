---
name: semantic-release-versioning
description: Use when preparing a release changelog and version bump after merging to main
category: developer
kit: developer
role: Developer
provider: codex
---

# Semantic Release Versioning (Codex CLI)

## Overview

Cuts a version bump, changelog, and git tag from Conventional Commit history using semantic-release, so the release version and notes are derived mechanically from commit messages instead of decided by hand.

## When to Use

- Commits have merged to `main` (or the configured release branch) and a new version needs to be published.
- A changelog needs to be generated from commit history rather than written manually.
- Setting up or debugging a semantic-release pipeline for the first time on a repo.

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
      "id": "node-npx",
      "label": "Node.js/npx installed (needed to run the semantic-release CLI)",
      "check": {"kind": "binary", "value": "npx"},
      "severity": "warn",
      "install": "https://nodejs.org/en/download",
      "docs": "https://semantic-release.gitbook.io/semantic-release/usage/getting-started"
    }
  ]
}
```

`git` blocks. `node-npx` only warns, since semantic-release may run through CI's own invocation rather than a local `npx`.

## Workflow

Run the dry-run through Codex's sandboxed shell exec tool. `npx semantic-release --dry-run` may need network egress to resolve packages if they aren't already cached — if that fails, tell the user rather than assuming the dry-run result. **Never run the real (non-dry-run) `npx semantic-release`** from this sandboxed session — the actual publish (tag push, package/GitHub release) should run from CI, which has the right credentials and a reproducible environment.

1. Confirm commit history since the last tag follows Conventional Commits: `git log $(git describe --tags --abbrev=0)..HEAD --oneline`.
2. Read the release config to confirm the plugins this project needs are present.
3. Run `npx semantic-release --dry-run` to compute the next version and changelog without publishing anything.
4. Report the dry-run's computed version, generated notes, and per-commit classification back to the user.
5. If the user wants the release cut, tell them to trigger it through CI rather than attempting the non-dry-run command from the sandbox.
6. After CI runs the real release, verify the outputs (new tag, `CHANGELOG.md` commit, published artifact) via `git log`/`git tag`.
7. If no release was cut, check the log for "no relevant changes" and report which commits were ignored and why.

## Common Mistakes

- Attempting the real (non-dry-run) `semantic-release` command inside the sandbox — it likely lacks the publish credentials (`NPM_TOKEN`, `GITHUB_TOKEN`) CI has, and even if it succeeded, publishing from a throwaway sandbox isn't reproducible.
- Merging commits with non-conventional messages and not flagging it to the user.
- Suggesting a manual edit to `CHANGELOG.md` or `package.json`'s version — semantic-release owns both.
- Treating a network-egress failure during the dry-run as "no release needed" instead of reporting the sandbox limitation.
- Skipping the dry-run and going straight to "it should work."
