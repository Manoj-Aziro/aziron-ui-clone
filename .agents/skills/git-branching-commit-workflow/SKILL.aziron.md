---
name: git-branching-commit-workflow
description: Use when starting new feature work or preparing commits and branch/commit conventions must stay consistent
category: developer
kit: developer
role: Developer
provider: aziron
---

# Git Branching & Commit Workflow (Aziron)

## Overview

Establishes a consistent branch-naming and commit-message convention (Conventional Commits) for new feature work, so history stays readable, `git bisect` stays useful, and downstream tooling (changelog generators, semantic-release) can parse it automatically. `aziron skill install git-branching-commit-workflow` already ran the `git`/`git-identity` prechecks below before this skill was deployed.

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

`git` blocks install entirely; `git-identity` only warns and offers the `set-git-name`/`set-git-email` setup steps interactively through `aziron skill install`'s prompt flow — replace the placeholder name/email before accepting them.

## Workflow

1. If the `git-identity` warning fired during install, run the offered setup steps (or `git config --global user.name`/`user.email` manually) before making any commit.
2. Sync with the default branch before branching: `git fetch origin && git switch main && git pull --ff-only`.
3. Create a feature branch using the repo's naming convention: `git switch -c feature/<ticket-id>-<short-slug>` (or `fix/`, `chore/`, `refactor/`, etc.) — check `CONTRIBUTING.md` for the repo's actual prefix taxonomy; `feature/`, `fix/`, `chore/` is a safe default when none is documented.
4. Stage deliberately, one logical change at a time: `git add <specific files>` rather than `git add -A`.
5. Write commit messages in Conventional Commits format: `<type>(<scope>): <description>` — common types are `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`.
6. Mark breaking changes explicitly with `!` (`feat(api)!: ...`) or a `BREAKING CHANGE: <description>` footer — this is what release tooling scans for a major bump.
7. Rebase onto the latest default branch instead of merging it in: `git fetch origin && git rebase origin/main`.
8. Push and open the PR: `git push -u origin <branch-name>` (`--force-with-lease`, never plain `--force`, if the rebase requires a force-push).

## Common Mistakes

- Treating the `warn`-severity identity check as "done" — a warning means the skill installed, not that commits will actually carry the right author identity.
- Branch names that don't match the repo's convention — breaks automation that parses branch prefixes for labels/changelogs.
- Commit messages that don't follow Conventional Commits — release tooling can't classify them, so a real fix never triggers a release.
- Merging the default branch into a feature branch repeatedly instead of rebasing — produces a tangled, hard-to-review history.
- Forgetting the `!` or `BREAKING CHANGE:` marker on a breaking commit — release tooling ships it as a minor/patch instead of a major.
