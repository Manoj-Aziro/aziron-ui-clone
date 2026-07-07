---
name: git-branching-commit-workflow
description: Use when starting new feature work or preparing commits and branch/commit conventions must stay consistent
category: developer
kit: developer
role: Developer
provider: claude
---

# Git Branching & Commit Workflow (Claude Code)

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

`git` blocks — nothing in this workflow works without it. The identity check only warns.

## Workflow

Use the Bash tool for every command below.

1. Check git identity: `git config user.name` and `git config user.email`. If either is unset, **stop and ask the user** for the values before running `git config --global user.name "..."` / `user.email "..."` — this is a machine-wide setting, not something to guess or default.
2. Sync with the default branch: `git fetch origin && git switch main && git pull --ff-only`.
3. Create a feature branch using the repo's naming convention: `git switch -c feature/<ticket-id>-<short-slug>` (or `fix/`, `chore/`, `refactor/`) — check `CONTRIBUTING.md` for the repo's actual prefix taxonomy first.
4. Stage deliberately: `git add <specific files>`, never `git add -A`, so unrelated changes the user didn't ask about don't get swept into the commit.
5. Write commit messages in Conventional Commits format: `<type>(<scope>): <description>` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`).
6. Mark breaking changes explicitly with `!` (`feat(api)!: ...`) or a `BREAKING CHANGE:` footer.
7. Rebase onto the latest default branch instead of merging it in: `git fetch origin && git rebase origin/main`. If the rebase produces conflicts, resolve them and show the user the resolution before continuing — don't silently pick a side.
8. Before pushing, show the user the commits about to be pushed (`git log --oneline origin/main..HEAD`) and get confirmation, especially before any `--force-with-lease` push.

## Common Mistakes

- Guessing or defaulting `git config --global user.name`/`user.email` instead of asking the user — this setting affects every repo on their machine, not just this one.
- Running `git add -A`/`git commit -a` to "save time" instead of staging the specific files the user actually changed for this task.
- Branch names or commit messages that don't match the repo's real convention because `CONTRIBUTING.md` was never checked.
- Force-pushing (even with `--force-with-lease`) without telling the user first — they may have local work based on the branch's current state.
- Merging the default branch into a feature branch repeatedly instead of rebasing — produces a tangled history that's harder to review and bisect.
