---
name: git-branching-commit-workflow
description: Use when starting new feature work or preparing commits and branch/commit conventions must stay consistent
category: developer
kit: developer
role: Developer
---

# Git Branching & Commit Workflow

## Overview

Establishes a consistent branch-naming and commit-message convention (Conventional Commits) for new feature work, so history stays readable, `git bisect` stays useful, and downstream tooling (changelog generators, semantic-release) can parse it automatically.

## When to Use

- Starting a new feature, fix, or chore and a branch needs to be created.
- About to write a commit message and the repo expects a consistent format.
- Preparing a set of commits for review/merge and history needs to be clean before pushing.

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
      "id": "git-identity",
      "label": "git user.name/user.email configured",
      "check": {"kind": "command", "argv": ["git", "config", "user.email"]},
      "severity": "warn",
      "docs": "https://git-scm.com/book/en/v2/Getting-Started-First-Time-Git-Setup",
      "setup": [
        {"id": "set-git-name", "label": "Set git user.name globally", "kind": "command", "argv": ["git", "config", "--global", "user.name", "Your Name"]},
        {"id": "set-git-email", "label": "Set git user.email globally", "kind": "command", "argv": ["git", "config", "--global", "user.email", "you@example.com"]}
      ]
    }
  ]
}
```

`git` blocks — nothing in this workflow works without it. The identity check only warns, since a missing `user.email` is commonly finished interactively (and the placeholder values above need to be replaced with the real name/email before running).

## Workflow

1. Confirm git identity is configured: `git config user.name` and `git config user.email`; set with `git config --global user.name "..."` / `git config --global user.email "..."` if either is missing.
2. Sync with the default branch before branching: `git fetch origin && git switch main && git pull --ff-only`.
3. Create a feature branch using the repo's naming convention: `git switch -c feature/<ticket-id>-<short-slug>` (or `fix/`, `chore/`, `refactor/`, etc.) — check `CONTRIBUTING.md` for the repo's actual prefix taxonomy; `feature/`, `fix/`, `chore/` is a safe default when none is documented.
4. Stage deliberately, one logical change at a time: `git add <specific files>` rather than `git add -A`, so unrelated changes don't get swept into the same commit.
5. Write commit messages in Conventional Commits format: `<type>(<scope>): <description>` — common types are `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`. Example: `git commit -m "feat(auth): add refresh-token rotation"`.
6. Mark breaking changes explicitly: `feat(api)!: remove legacy /v1 endpoint` or a `BREAKING CHANGE: <description>` footer in the commit body — this is what changelog/release tooling scans to decide a major version bump.
7. Keep the branch current by rebasing onto the latest default branch instead of merging it in: `git fetch origin && git rebase origin/main`.
8. Push and open the PR: `git push -u origin <branch-name>` (use `--force-with-lease` instead of `--force` if a rebase requires a force-push, to avoid clobbering someone else's pushes to the same branch).

## Common Mistakes

- Branch names that don't match the repo's convention (`my-fix` instead of `fix/ticket-123-short-desc`) — breaks automation that parses branch prefixes for labels/changelogs.
- Commit messages that don't follow Conventional Commits (`"fixed stuff"`) — changelog/semantic-release tooling can't classify them, so a real fix never triggers a release.
- Merging the default branch into a feature branch repeatedly instead of rebasing — produces a tangled history with redundant merge commits that's harder to review and bisect.
- Squashing unrelated changes into a single commit — makes `git bisect` and code review harder; keep each commit scoped to one logical change.
- Forgetting the `!` or `BREAKING CHANGE:` marker on a breaking commit — release tooling then ships it as a minor/patch instead of the major version consumers expect.
- Using `git push --force` on a shared branch instead of `--force-with-lease` — silently discards a teammate's commits pushed since your last fetch.
