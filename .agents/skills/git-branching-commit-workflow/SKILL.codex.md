---
name: git-branching-commit-workflow
description: Use when starting new feature work or preparing commits and branch/commit conventions must stay consistent
category: developer
kit: developer
role: Developer
provider: codex
---

# Git Branching & Commit Workflow (Codex CLI)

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

Run git commands through Codex's sandboxed shell exec tool. `git push` requires network egress, which may be restricted in the sandbox — if it fails, give the user the exact command to run outside the sandbox rather than retrying.

1. Check git identity: `git config user.name` and `git config user.email`. If either is unset, tell the user the exact `git config --global user.name "..."` / `user.email "..."` commands to run themselves rather than guessing values.
2. Sync with the default branch: `git fetch origin && git switch main && git pull --ff-only`.
3. Create a feature branch using the repo's naming convention: `git switch -c feature/<ticket-id>-<short-slug>` (or `fix/`, `chore/`, `refactor/`) — check `CONTRIBUTING.md` first.
4. Stage deliberately: `git add <specific files>`, never `git add -A`.
5. Write commit messages in Conventional Commits format: `<type>(<scope>): <description>` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`).
6. Mark breaking changes explicitly with `!` (`feat(api)!: ...`) or a `BREAKING CHANGE:` footer.
7. Rebase onto the latest default branch instead of merging it in: `git fetch origin && git rebase origin/main`.
8. Attempt `git push -u origin <branch-name>`; if network egress is blocked in the sandbox, report the exact command and branch name so the user can push from outside it.

## Common Mistakes

- Guessing the global git identity instead of asking the user to set it — it affects every repo on their machine, and the sandbox has no way to confirm whose identity it should be.
- Running `git add -A` instead of staging the specific files relevant to this change.
- Assuming a failed `git push` means the branch/commits are broken, rather than recognizing it's a sandbox network restriction.
- Branch names or commit messages that don't match the repo's real convention because `CONTRIBUTING.md` was never checked.
- Merging the default branch into a feature branch repeatedly instead of rebasing — produces a tangled history.
