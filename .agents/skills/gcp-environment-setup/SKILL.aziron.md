---
name: gcp-environment-setup
description: Use when a machine needs gcloud configured before running GCP-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# GCP Environment Setup (Aziron)

## Overview

Configures the Google Cloud CLI (`gcloud`) and an authenticated session (user login or service account) with a target project so subsequent GCP-facing commands (Terraform, Deployment Manager, `gcloud` deploy scripts) succeed on this machine. `aziron skill install gcp-environment-setup` already ran the `binary:gcloud` precheck below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "gcloud" },
      "severity": "block",
      "install": "https://cloud.google.com/sdk/docs/install",
      "docs": "https://cloud.google.com/sdk/gcloud",
      "setup": [
        {
          "id": "install-gcloud",
          "label": "Install Google Cloud CLI (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "google-cloud-sdk"]
        }
      ]
    },
    {
      "id": "gcloud-credentials",
      "label": "gcloud resolves to an authenticated account",
      "check": {
        "kind": "command",
        "argv": ["gcloud", "auth", "list"]
      },
      "severity": "warn",
      "docs": "https://cloud.google.com/sdk/docs/authorizing",
      "setup": [
        {
          "id": "gcloud-login",
          "label": "Run gcloud auth login",
          "kind": "command",
          "argv": ["gcloud", "auth", "login"]
        }
      ]
    }
  ]
}
```

The `gcloud-cli` prerequisite blocks install; `gcloud-credentials` only warns and offers the `gcloud auth login` setup step interactively through `aziron skill install`'s prompt flow.

## Workflow

1. If the credential warning fired during install, run the offered setup step (`gcloud auth login`) or `gcloud auth activate-service-account --key-file=<path>` for CI, then re-run `gcloud auth list` to confirm.
2. Set the target project: `gcloud config set project <project-id>`.
3. Hand off to the specific GCP-facing skill/kit member you actually need (Terraform, GKE deploy, etc.) — this skill only establishes the base authenticated session and project.
4. For CI runners installing this skill non-interactively, prefer Workload Identity Federation over service account JSON keys, and set `CLOUDSDK_CORE_PROJECT`/`GOOGLE_APPLICATION_CREDENTIALS` via the runner's secret store rather than `gcloud auth login`.

## Common Mistakes

- Treating the `warn`-severity credential check as "done" — a warning means the skill installed, not that GCP calls will succeed yet.
- Multiple accounts authenticated but the wrong one active — always confirm with `gcloud auth list` and `gcloud config list` after switching.
- Long-lived service account JSON keys left on a CI runner with no rotation — prefer Workload Identity Federation.
