---
name: semantic-release-versioning
description: Use when preparing a release changelog and version bump after merging to main
category: developer
kit: developer
role: Developer
provider: aziron
---

# Semantic Release Versioning (Aziron)

## Overview

Cuts a version bump, changelog, and git tag from Conventional Commit history using semantic-release, so the release version and notes are derived mechanically from commit messages instead of decided by hand. `aziron skill install semantic-release-versioning` already ran the `git`/`node-npx` prechecks below before this skill was deployed.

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

`git` blocks install entirely. `node-npx` only warns, since semantic-release may already run through a different invocation in this repo's CI.

## Workflow

1. If the `node-npx` prerequisite warned during install, confirm how this repo actually invokes semantic-release (local `npx`, a CI-provided binary, a Docker image) before proceeding.
2. Confirm commit history since the last tag follows Conventional Commits: `git log $(git describe --tags --abbrev=0)..HEAD --oneline`.
3. Verify `.releaserc`/`release.config.js` (or `package.json`'s `release` key) has the plugins this project needs.
4. Dry-run first to see the computed version and changelog without publishing anything: `npx semantic-release --dry-run`.
5. Review the dry-run output: version number, generated notes, and which commits landed in which section.
6. Run the real release from CI, not a local machine, once merged to the release branch: `npx semantic-release`.
7. Confirm the outputs afterward: a new annotated git tag, an updated `CHANGELOG.md` commit, and (if configured) a published package/GitHub release.
8. If no release was cut, check the log for "no relevant changes" — usually every commit since the last tag was a type semantic-release ignores.

## Common Mistakes

- Running the real `semantic-release` command locally against the real remote instead of `--dry-run` — creates tags/publishes from a non-reproducible environment and can duplicate what CI is about to cut.
- Merging commits with non-conventional messages — semantic-release silently skips them when computing the next version.
- Manually editing `CHANGELOG.md` or hand-bumping the version in `package.json` — semantic-release owns both.
- Forgetting the `!`/`BREAKING CHANGE:` marker on a breaking commit — ships as a minor/patch instead of a major.
- Skipping the dry-run before the first real release — misconfigured plugins/tokens then only surface during the actual publish attempt.
