---
name: cicd-pipeline-authoring
description: Use when a CI/CD pipeline for build, test, or deploy needs to be created or a failing pipeline run needs to be debugged
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# CI/CD Pipeline Authoring (GitHub Copilot)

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

Edit the workflow YAML as a normal file edit; run `git`/`gh` commands through the VS Code integrated terminal ("Run in Terminal").

1. Author or edit `.github/workflows/<name>.yml` — `on:` triggers, `jobs:` with `needs:` for ordering, and `strategy.matrix` for cross-version/OS coverage.
2. Reference secrets/config via `${{ secrets.NAME }}` / `${{ vars.NAME }}`, scoped with `environment:` — never write a real secret value into the YAML.
3. Check `gh auth status` in the terminal before using `gh`. If it fails, ask the user to run `gh auth login` directly — it opens a browser for OAuth consent Copilot cannot complete on the user's behalf.
4. Debug a failing run with `gh run list --workflow=<name>.yml` then `gh run view <run-id> --log-failed` rather than pasting the entire log into chat.
5. Before running `gh workflow run`, confirm the branch/ref with the user — it triggers a real pipeline execution, possibly touching a deploy environment.

## Common Mistakes

- Writing a placeholder secret value directly into the workflow YAML instead of `secrets.*` from the start.
- Trying to script `gh auth login`'s browser OAuth flow instead of asking the user to run it.
- Pasting the full `gh run view <run-id> --log` into chat instead of using `--log-failed`.
- Running `gh workflow run` against the wrong ref without confirming with the user first.
