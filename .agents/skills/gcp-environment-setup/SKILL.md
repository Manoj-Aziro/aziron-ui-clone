---
name: gcp-environment-setup
description: Use when a machine needs gcloud configured before running GCP-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# GCP Environment Setup

## Overview

Configures the Google Cloud CLI (`gcloud`) and an authenticated session (user login or service account) with a target project so subsequent GCP-facing commands (Terraform, Deployment Manager, `gcloud` deploy scripts) succeed on this machine.

## When to Use

- A fresh machine or CI runner needs to call GCP APIs for the first time.
- `gcloud auth list` shows no active account, or commands fail with "no project" errors.
- Switching between multiple GCP projects/accounts for different environments.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "gcloud-cli",
      "label": "Google Cloud CLI (gcloud) installed",
      "check": {"kind": "binary", "value": "gcloud"},
      "severity": "block",
      "install": "https://cloud.google.com/sdk/docs/install",
      "docs": "https://cloud.google.com/sdk/gcloud",
      "setup": [
        {"id": "install-gcloud", "label": "Install Google Cloud CLI (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "google-cloud-sdk"]}
      ]
    },
    {
      "id": "gcloud-credentials",
      "label": "gcloud resolves to an authenticated account",
      "check": {"kind": "command", "argv": ["gcloud", "auth", "list"]},
      "severity": "warn",
      "docs": "https://cloud.google.com/sdk/docs/authorizing",
      "setup": [
        {"id": "gcloud-login", "label": "Run gcloud auth login", "kind": "command", "argv": ["gcloud", "auth", "login"]}
      ]
    }
  ]
}
```

The `gcloud-cli` check blocks (no point continuing without `gcloud` installed); the `gcloud-credentials` check only warns, since login is commonly finished interactively after install.

## Workflow

1. Verify the CLI: `gcloud --version` — expect a `Google Cloud SDK` version line. If missing, install via the OS package manager (`brew install google-cloud-sdk`, `apt` via Google's package repo, or the official installer).
2. Authenticate:
   - Interactive user login (local/dev): `gcloud auth login` — opens a browser.
   - Service account (CI/automation): `gcloud auth activate-service-account --key-file=<path-to-key.json>`.
3. Set the target project: `gcloud config set project <project-id>`.
4. Confirm the active account and project: `gcloud auth list` (active account marked with `*`) and `gcloud config list` (shows `project`, `account`, `region`/`zone` if set).
5. For CI runners, prefer Workload Identity Federation (`google-github-actions/auth` with `workload_identity_provider`) over long-lived service account JSON keys.

## Common Mistakes

- Multiple accounts authenticated but the wrong one active — `gcloud auth list` shows several with only one starred; switch with `gcloud config set account <email>`.
- Commands failing with "no project" errors because `gcloud config set project` was never run, even though auth succeeded.
- Long-lived service account JSON keys downloaded to a CI runner instead of Workload Identity Federation — rotate or eliminate these.
