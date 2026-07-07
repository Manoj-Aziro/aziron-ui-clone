---
name: cicd-pipeline-authoring
description: Use when a CI/CD pipeline for build, test, or deploy needs to be created or a failing pipeline run needs to be debugged
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# CI/CD Pipeline Authoring (Aziron)

## Overview

Structures a build/test/deploy pipeline as workflow YAML (jobs, `needs`, matrix), and debugs a failing run using the provider's CLI (`gh`/`glab`) instead of scrolling the full web UI log. `aziron skill install cicd-pipeline-authoring` already ran the `binary:git`/`binary:gh`/`gh auth status` prechecks below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "git" },
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "gh-cli",
      "label": "GitHub CLI (gh) installed",
      "check": { "kind": "binary", "value": "gh" },
      "severity": "warn",
      "install": "https://cli.github.com/",
      "docs": "https://cli.github.com/manual/",
      "setup": [
        {
          "id": "install-gh",
          "label": "Install GitHub CLI (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "gh"]
        }
      ]
    },
    {
      "id": "gh-auth",
      "label": "gh authenticated against GitHub",
      "check": {
        "kind": "command",
        "argv": ["gh", "auth", "status"]
      },
      "severity": "warn",
      "docs": "https://cli.github.com/manual/gh_auth_login",
      "setup": [
        {
          "id": "gh-login",
          "label": "Run gh auth login",
          "kind": "command",
          "argv": ["gh", "auth", "login"]
        }
      ]
    }
  ]
}
```

`git-cli` blocks install; `gh-cli`/`gh-auth` only warn and offer the `gh auth login` setup step interactively through `aziron skill install`'s prompt flow.

## Workflow

1. If the `gh-auth` warning fired during install, run the offered setup step (`gh auth login`) or authenticate with a fine-grained token via `gh auth login --with-token < token-file`, then re-run `gh auth status` to confirm.
2. Author the workflow YAML under `.github/workflows/<name>.yml` — `on:` triggers, `jobs:` with `needs:` for ordering and `strategy.matrix` for cross-version/OS coverage.
3. Reference secrets/config via `${{ secrets.NAME }}` / `${{ vars.NAME }}`, scoped with `environment:` — never hardcode credentials.
4. Debug a failing run with `gh run list --workflow=<name>.yml` then `gh run view <run-id> --log-failed`; re-trigger with `gh workflow run <name>.yml --ref <branch>` if `workflow_dispatch:` is declared.
5. For CI-runner-side automation installing this skill non-interactively, authenticate `gh` via `GH_TOKEN`/`GITHUB_TOKEN` from the runner's secret store rather than `gh auth login`.

## Common Mistakes

- Treating the `warn`-severity `gh-auth` check as "done" — a warning means `gh` is installed, not that it can act on the repo yet.
- Hardcoding a secret value in the workflow YAML "temporarily" — it's in git history permanently the moment it's committed.
- Debugging with the full `gh run view <run-id> --log` instead of `--log-failed`.
- Forgetting a workflow needs `workflow_dispatch:` before `gh workflow run` can target it.
