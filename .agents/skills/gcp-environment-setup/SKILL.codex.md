---
name: gcp-environment-setup
description: Use when a machine needs gcloud configured before running GCP-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# GCP Environment Setup (Codex CLI)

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

## Workflow

Run commands through Codex's shell exec tool. `gcloud auth login` requires a browser for consent, and it will not work inside Codex's sandboxed, non-interactive exec — this step must be escalated to the user or run outside the sandbox.

1. Verify the CLI: `gcloud --version` — expect a `Google Cloud SDK` version line. If missing, install via the OS package manager (`brew install google-cloud-sdk`, `apt` via Google's package repo).
2. Check whether an account already resolves: `gcloud auth list`. If it shows no active account, tell the user the exact command to run themselves (`gcloud auth login`, or `gcloud auth activate-service-account --key-file=<path>` for CI) outside the sandbox, then wait for confirmation.
3. Re-run `gcloud auth list` after the user confirms, then set the project: `gcloud config set project <project-id>`.
4. Respect an existing `CLOUDSDK_CORE_PROJECT` or an already-configured `gcloud config get-value project` rather than assuming a project.
5. Never write service account key file contents into files you create or echo them back — treat them as secrets even if visible in captured command output.

## Common Mistakes

- Attempting to run `gcloud auth login` inside the sandboxed exec tool — it will hang or fail waiting for browser consent that can't be supplied.
- Treating a single successful `gcloud auth list` as permanent — credentials can expire or be revoked mid-session; re-check before long-running operations.
- Switching `gcloud config set project` to unblock a command without telling the user which project is now targeted.
