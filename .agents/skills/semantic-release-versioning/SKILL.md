---
name: semantic-release-versioning
description: Use when preparing a release changelog and version bump after merging to main
category: developer
kit: developer
role: Developer
---

# Semantic Release Versioning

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

`git` blocks — semantic-release reads tags and commit history directly from it. `npx` only warns, since semantic-release itself may already be installed as a project dependency or invoked a different way in CI.

## Workflow

1. Confirm commit history since the last tag actually follows Conventional Commits: `git log $(git describe --tags --abbrev=0)..HEAD --oneline` — semantic-release parses `feat`/`fix`/`BREAKING CHANGE` to decide the next version, so malformed messages produce no release or the wrong bump.
2. Verify `.releaserc`/`release.config.js` (or the `release` key in `package.json`) has the plugins this project needs, typically `@semantic-release/commit-analyzer`, `@semantic-release/release-notes-generator`, `@semantic-release/changelog`, `@semantic-release/npm` or `@semantic-release/github`, and `@semantic-release/git`.
3. Dry-run first to see the computed version and changelog without publishing anything: `npx semantic-release --dry-run`.
4. Review the dry-run output: the next version number, the generated release notes, and which commits landed in which section (Features / Bug Fixes / BREAKING CHANGES).
5. Run the real release from CI (not a local machine), once merged to the release branch, so tags/publish/GitHub release all come from one authoritative, reproducible run: `npx semantic-release`.
6. Confirm the outputs afterward: a new annotated git tag (e.g. `v2.4.0`), an updated `CHANGELOG.md` commit, and (if configured) a published package or GitHub release.
7. If no release was cut, check the dry-run/CI log for "no relevant changes" — it usually means every commit since the last tag was a type semantic-release ignores (`chore`, `docs`, `style` without a `!`).

## Common Mistakes

- Running `semantic-release` (not `--dry-run`) locally against the real remote — it creates tags and publishes from a non-reproducible environment, and can duplicate a release CI is also about to cut.
- Merging commits with non-conventional messages ("misc changes") — semantic-release silently skips them when computing the next version, so a real fix never ships a patch release.
- Manually editing `CHANGELOG.md` or hand-bumping the version in `package.json` — semantic-release owns both; manual edits get overwritten or cause merge conflicts on the next release.
- Forgetting the `!` or `BREAKING CHANGE:` marker on a breaking commit — ships as a minor/patch instead of the major version consumers expect.
- Skipping the dry-run before the first real release on a repo — misconfigured plugins (e.g. a missing `NPM_TOKEN`/`GITHUB_TOKEN` in CI) then only surface during the actual publish attempt.
