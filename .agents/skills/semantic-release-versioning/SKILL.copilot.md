---
name: semantic-release-versioning
description: Use when preparing a release changelog and version bump after merging to main
category: developer
kit: developer
role: Developer
provider: copilot
---

# Semantic Release Versioning (GitHub Copilot)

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

Run the dry-run through the VS Code integrated terminal ("Run in Terminal"); open `.releaserc`/`release.config.js`/`package.json` in the editor to check plugin configuration. **Never run the real (non-dry-run) `npx semantic-release` from the terminal on the user's behalf** — the actual publish should run from CI, not an interactive session.

1. Confirm commit history since the last tag follows Conventional Commits: `git log $(git describe --tags --abbrev=0)..HEAD --oneline`.
2. Open the release config to confirm the plugins this project needs are present.
3. Run `npx semantic-release --dry-run` in the terminal to compute the next version and changelog without publishing anything.
4. Report the dry-run's computed version, generated notes, and per-commit classification back to the user.
5. If the user wants the release cut, point them to CI (or ask them to run it themselves) rather than running the non-dry-run command yourself.
6. After CI runs the real release, verify the outputs (new tag, `CHANGELOG.md` commit, published artifact) via `git log`/`git tag`.
7. If no release was cut, check the log for "no relevant changes" and report which commits were ignored and why.

## Common Mistakes

- Running the real (non-dry-run) `semantic-release` command in the terminal on the user's behalf — always defer the actual publish to CI.
- Merging commits with non-conventional messages and not flagging it to the user.
- Suggesting a manual edit to `CHANGELOG.md` or `package.json`'s version — semantic-release owns both.
- Not carefully reading the dry-run output for a missing `!`/`BREAKING CHANGE:` marker before reporting the expected version.
- Skipping the dry-run and going straight to "it should work."
