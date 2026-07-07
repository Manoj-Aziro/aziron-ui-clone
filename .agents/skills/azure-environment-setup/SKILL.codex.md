---
name: azure-environment-setup
description: Use when a machine needs Azure CLI access configured before running Azure-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# Azure Environment Setup (Codex CLI)

## Overview

Configures the Azure CLI (`az`) and an authenticated session (interactive login or service principal) so subsequent Azure-facing commands (Terraform, Bicep, `az deployment` scripts) succeed on this machine.

## When to Use

- A fresh machine or CI runner needs to call Azure APIs for the first time.
- `az account show` fails or no subscription is currently selected.
- Switching between multiple Azure subscriptions/tenants for different environments.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "az-cli",
      "label": "Azure CLI installed",
      "check": {"kind": "binary", "value": "az"},
      "severity": "block",
      "install": "https://learn.microsoft.com/en-us/cli/azure/install-azure-cli",
      "docs": "https://learn.microsoft.com/en-us/cli/azure/",
      "setup": [
        {"id": "install-az-cli", "label": "Install Azure CLI (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "azure-cli"]}
      ]
    },
    {
      "id": "az-credentials",
      "label": "Azure CLI session resolves to an active subscription",
      "check": {"kind": "command", "argv": ["az", "account", "show"]},
      "severity": "warn",
      "docs": "https://learn.microsoft.com/en-us/cli/azure/authenticate-azure-cli",
      "setup": [
        {"id": "az-login", "label": "Run az login", "kind": "command", "argv": ["az", "login"]}
      ]
    }
  ]
}
```

## Workflow

Run commands through Codex's shell exec tool. `az login` (interactive/device-code) and service-principal browser consent require interactive stdin or a browser — these will not work inside Codex's sandboxed, non-interactive exec and must be escalated to the user or run outside the sandbox.

1. Verify the CLI: `az --version` — expect an `azure-cli` version line. If missing, install via the OS package manager (`brew install azure-cli`, `apt` via Microsoft's package repo).
2. Check whether a session already resolves: `az account show`. If it fails, tell the user the exact command to run themselves (`az login`, or the service-principal login for CI) outside the sandbox, then wait for confirmation.
3. Re-run `az account show` after the user confirms, then select the subscription: `az account set --subscription <subscription-id-or-name>`.
4. Respect an existing `AZURE_SUBSCRIPTION_ID` or `--subscription` already set in the environment rather than assuming the default subscription.
5. Never write service principal secrets or client secrets into files you create or echo them back — treat them as secrets even if visible in captured command output.

## Common Mistakes

- Attempting to run `az login` inside the sandboxed exec tool — it will hang or fail waiting for input that can't be supplied.
- Treating a single successful `az account show` as permanent — Azure CLI tokens expire mid-session; re-check before long-running operations.
- Switching the active subscription via `az account set` to unblock a command without telling the user which subscription is now targeted.
