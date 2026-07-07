---
name: git-branching-commit-workflow
description: Use when starting new feature work or preparing commits and branch/commit conventions must stay consistent
category: developer
kit: developer
role: Developer
provider: copilot
---

# Git Branching & Commit Workflow (GitHub Copilot)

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

Run git commands through the VS Code integrated terminal or the Source Control panel, confirming branch names and commit messages with the user before executing.

1. Check git identity: `git config user.name` and `git config user.email`. If either is unset, ask the user to provide the values before running `git config --global user.name "..."` / `user.email "..."` in the terminal.
2. Sync with the default branch: `git fetch origin && git switch main && git pull --ff-only`.
3. Create a feature branch using the repo's naming convention: `git switch -c feature/<ticket-id>-<short-slug>` (or `fix/`, `chore/`, `refactor/`) — check `CONTRIBUTING.md` first.
4. Stage deliberately in the Source Control panel or via `git add <specific files>` — avoid "stage all" when the working tree has unrelated changes.
5. Write commit messages in Conventional Commits format: `<type>(<scope>): <description>` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`).
6. Mark breaking changes explicitly with `!` (`feat(api)!: ...`) or a `BREAKING CHANGE:` footer.
7. Rebase onto the latest default branch instead of merging it in: `git fetch origin && git rebase origin/main`; if conflicts appear, resolve them in the editor and show the user the diff before continuing.
8. Before pushing, show the user `git log --oneline origin/main..HEAD` and confirm, especially before any `--force-with-lease` push.

## Common Mistakes

- Guessing or defaulting the global git identity instead of asking the user — it affects every repo on their machine.
- Staging everything in the Source Control panel instead of only the files relevant to this change.
- Branch names or commit messages that don't match the repo's real convention because `CONTRIBUTING.md` was never checked.
- Force-pushing without confirming with the user first, even with `--force-with-lease`.
- Merging the default branch into a feature branch repeatedly instead of rebasing — produces a tangled history.
