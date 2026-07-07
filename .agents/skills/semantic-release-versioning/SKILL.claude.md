---
name: semantic-release-versioning
description: Use when preparing a release changelog and version bump after merging to main
category: developer
kit: developer
role: Developer
provider: claude
---

# Semantic Release Versioning (Claude Code)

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

Use Bash to inspect commit history and run the dry-run; use Read to check `.releaserc`/`release.config.js`/`package.json`. **Never run `npx semantic-release` without `--dry-run` from this session** — a real release publishes a tag/package/GitHub release from whatever machine runs it, and that should be CI, not an interactive agent session.

1. Confirm commit history since the last tag follows Conventional Commits: `git log $(git describe --tags --abbrev=0)..HEAD --oneline`.
2. Read the release config to confirm the plugins this project needs are present (`commit-analyzer`, `release-notes-generator`, `changelog`, `npm`/`github`, `git`).
3. Run `npx semantic-release --dry-run` via Bash to compute the next version and changelog without publishing anything.
4. Report the dry-run's computed version, generated notes, and per-commit classification back to the user.
5. If the user wants the release actually cut, tell them to trigger it through CI (or run it themselves outside this session) rather than running the non-dry-run command via Bash yourself.
6. After CI runs the real release, verify the outputs: new tag, `CHANGELOG.md` commit, published artifact — via `git log`/`git tag`, not by assuming success.
7. If no release was cut, check the log for "no relevant changes" and report which commits were ignored and why.

## Common Mistakes

- Running the real (non-dry-run) `semantic-release` command via Bash on behalf of the user — this publishes from an interactive session instead of CI's reproducible environment; always defer the actual publish to CI.
- Merging commits with non-conventional messages and not flagging it — semantic-release silently skips them when computing the next version.
- Suggesting a manual edit to `CHANGELOG.md` or `package.json`'s version — semantic-release owns both; manual edits get overwritten or conflict.
- Not reading the dry-run output carefully enough to catch a missing `!`/`BREAKING CHANGE:` marker before reporting the expected version to the user.
- Skipping the dry-run entirely and going straight to "it should work" — always verify with `--dry-run` output before recommending a real release.
