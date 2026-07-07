---
name: gcp-environment-setup
description: Use when a machine needs gcloud configured before running GCP-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# GCP Environment Setup (GitHub Copilot)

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

Run commands through the VS Code integrated terminal (Copilot's "Run in Terminal" tool), confirming each command with the user before execution.

1. Verify the CLI: `gcloud --version` — expect a `Google Cloud SDK` version line. If missing, install via the OS package manager (`brew install google-cloud-sdk`, `apt` via Google's package repo).
2. Check whether an account already resolves: `gcloud auth list`. If it shows no active account, ask the user to run `gcloud auth login` directly in the terminal panel — it opens a browser for consent that Copilot cannot complete on the user's behalf.
3. Once the user confirms, re-run `gcloud auth list`, then set the project: `gcloud config set project <project-id>`.
4. Respect an existing `CLOUDSDK_CORE_PROJECT` or an already-configured `gcloud config get-value project` rather than assuming a project.
5. Never surface service account key file contents in chat, code suggestions, or committed files — treat them as secrets even if visible in terminal output.

## Common Mistakes

- Trying to script `gcloud auth login`'s browser consent flow instead of asking the user to run it interactively — it will hang.
- Treating a one-time successful `gcloud auth list` as permanent — credentials can expire or be revoked mid-session.
- Switching `gcloud config set project` to unblock a command without telling the user which project is now targeted.
