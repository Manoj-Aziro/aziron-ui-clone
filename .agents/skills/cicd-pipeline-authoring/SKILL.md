---
name: cicd-pipeline-authoring
description: Use when a CI/CD pipeline for build, test, or deploy needs to be created or a failing pipeline run needs to be debugged
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# CI/CD Pipeline Authoring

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

`git-cli` blocks install, since versioning the pipeline file requires it; `gh-cli`/`gh-auth` only warn — a pipeline can be authored and reviewed by reading YAML even without the CLI installed or logged in, though `gh` speeds up debugging considerably.

## Workflow

1. Structure the workflow file at `.github/workflows/<name>.yml`: declare `on:` triggers, then `jobs:` — each job runs on its own fresh runner, so share data between jobs via `needs:` + `outputs:` or artifacts, never assumed shared disk.
   ```yaml
   name: ci
   on:
     push:
       branches: [main]
     pull_request:
   jobs:
     test:
       strategy:
         matrix:
           node: [18, 20]
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: actions/setup-node@v4
           with: { node-version: "${{ matrix.node }}" }
         - run: npm ci && npm test
     deploy:
       needs: test
       runs-on: ubuntu-latest
       environment: production
       steps:
         - run: echo "deploy after tests pass on every matrix leg"
   ```
2. Use `strategy.matrix` to run the same job across versions/OSes without duplicating steps; use `needs:` to make a job (e.g. `deploy`) wait on another (e.g. `test`) and only run if it succeeded.
3. Gate deploys with `environment:` (GitHub Environments) so protected secrets and required reviewers apply only to that job, not the whole workflow.
4. Debug a failing run: `gh run list --workflow=<name>.yml` to find the run, then `gh run view <run-id> --log-failed` to see only the failing step's logs.
5. Re-trigger without a new commit: `gh workflow run <name>.yml --ref <branch>` (the workflow must declare `workflow_dispatch:` as a trigger).
6. Reference secrets/config via `${{ secrets.NAME }}` / `${{ vars.NAME }}` — never hardcode credentials in the YAML; scope secrets to the environment/job that needs them, not the whole workflow.

## Common Mistakes

- Assuming steps in different jobs share state — each job gets a fresh runner; pass data via `needs.<job>.outputs` or `actions/upload-artifact`/`download-artifact`, not assumed shared disk.
- Hardcoding a secret value in the workflow YAML "temporarily" — it's in git history permanently the moment it's committed; use `secrets.*` from the start.
- Debugging by reading the full `gh run view <run-id> --log` output instead of `--log-failed` — wastes time scrolling through every passing step.
- Forgetting a workflow needs `workflow_dispatch:` in `on:` before `gh workflow run` can target it — the command fails with "not found" otherwise.
