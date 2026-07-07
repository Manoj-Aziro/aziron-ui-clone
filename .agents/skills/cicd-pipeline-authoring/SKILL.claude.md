---
name: cicd-pipeline-authoring
description: Use when a CI/CD pipeline for build, test, or deploy needs to be created or a failing pipeline run needs to be debugged
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# CI/CD Pipeline Authoring (Claude Code)

## Overview

Structures a build/test/deploy pipeline as workflow YAML (jobs, `needs`, matrix), and debugs a failing run using the provider's CLI (`gh`/`glab`) instead of scrolling the full web UI log.

## When to Use

- A new CI/CD pipeline needs to be authored for build, test, or deploy.
- An existing pipeline run failed and the specific failing step needs to be found quickly.
- Secrets/environment-scoped config need to be wired into a pipeline without hardcoding them.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git-cli",
      "label": "git installed",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "gh-cli",
      "label": "GitHub CLI (gh) installed",
      "check": {"kind": "binary", "value": "gh"},
      "severity": "warn",
      "install": "https://cli.github.com/",
      "docs": "https://cli.github.com/manual/",
      "setup": [
        {"id": "install-gh", "label": "Install GitHub CLI (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "gh"]}
      ]
    },
    {
      "id": "gh-auth",
      "label": "gh authenticated against GitHub",
      "check": {"kind": "command", "argv": ["gh", "auth", "status"]},
      "severity": "warn",
      "docs": "https://cli.github.com/manual/gh_auth_login",
      "setup": [
        {"id": "gh-login", "label": "Run gh auth login", "kind": "command", "argv": ["gh", "auth", "login"]}
      ]
    }
  ]
}
```

## Workflow

Use Write/Edit for the workflow YAML itself and the Bash tool for `git`/`gh` commands.

1. Author or edit `.github/workflows/<name>.yml` directly with Write/Edit — structure `on:` triggers, `jobs:` with `needs:` for ordering, and `strategy.matrix` for cross-version/OS coverage.
2. Reference secrets/config via `${{ secrets.NAME }}` / `${{ vars.NAME }}`, scoped with `environment:` — never write an actual secret value into the YAML, even temporarily "to test."
3. Check `gh auth status` before using `gh`. If it fails, **stop and ask the user** to run `gh auth login` themselves — it opens a browser for OAuth consent that the Bash tool's non-interactive execution cannot complete.
4. Debug a failing run with `gh run list --workflow=<name>.yml` then `gh run view <run-id> --log-failed` — read only the failing step's log rather than pasting the entire run log back to the user.
5. Before running `gh workflow run` (which triggers a real pipeline execution, possibly touching a deploy environment), confirm with the user which branch/ref it will run against.

## Common Mistakes

- Writing a placeholder secret value directly into the workflow YAML instead of `secrets.*` from the start — even a "temporary" value is permanent in git history once committed.
- Attempting to drive `gh auth login`'s browser OAuth flow via Bash — it will hang waiting for input that can't be supplied.
- Dumping the full `gh run view <run-id> --log` into the conversation instead of `--log-failed` — buries the actual failure in noise.
- Running `gh workflow run` against the wrong ref without confirming — it can trigger a real deploy job.
