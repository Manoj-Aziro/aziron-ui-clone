---
name: cicd-pipeline-authoring
description: Use when a CI/CD pipeline for build, test, or deploy needs to be created or a failing pipeline run needs to be debugged
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# CI/CD Pipeline Authoring (Codex CLI)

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

Edit the workflow YAML with `apply_patch`; run `git`/`gh` commands through Codex's shell exec tool. `gh auth login`'s browser OAuth flow will not work inside the sandboxed, non-interactive exec.

1. Author or edit `.github/workflows/<name>.yml` — `on:` triggers, `jobs:` with `needs:` for ordering, and `strategy.matrix` for cross-version/OS coverage.
2. Reference secrets/config via `${{ secrets.NAME }}` / `${{ vars.NAME }}`, scoped with `environment:` — never write a real secret value into the YAML.
3. Check `gh auth status` before using `gh`. If it fails, tell the user to run `gh auth login` themselves outside the sandbox (or ensure `GH_TOKEN` is exported), then wait for confirmation.
4. Debug a failing run with `gh run list --workflow=<name>.yml` then `gh run view <run-id> --log-failed` rather than dumping the full log.
5. Treat `gh workflow run` as a consequential action requiring approval — it triggers a real pipeline execution, possibly touching a deploy environment; confirm the branch/ref first.

## Common Mistakes

- Writing a placeholder secret value directly into the workflow YAML instead of `secrets.*` from the start.
- Attempting to run `gh auth login`'s browser flow inside the sandbox instead of asking the user to authenticate outside it.
- Dumping the full `gh run view <run-id> --log` instead of using `--log-failed`.
- Running `gh workflow run` without approval — it's a write action that triggers real pipeline execution, not a read.
