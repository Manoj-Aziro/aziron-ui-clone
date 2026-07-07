---
name: azure-environment-setup
description: Use when a machine needs Azure CLI access configured before running Azure-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# Azure Environment Setup (Claude Code)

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

Use the Bash tool for every step below.

1. Verify the CLI: `az --version` — expect an `azure-cli` version line. If missing, install via the OS package manager (`brew install azure-cli`, `apt` via Microsoft's package repo).
2. Check whether a session already resolves: `az account show`. If it fails, **stop and ask the user** to run `az login` (interactive/device-code browser flow) or supply service principal credentials themselves — both require a browser or manual code entry that the Bash tool's non-interactive execution cannot complete.
3. Once the user confirms, re-run `az account show`, then select the subscription: `az account set --subscription <subscription-id-or-name>`.
4. Respect an existing `AZURE_SUBSCRIPTION_ID` or `--subscription` already in use in the project rather than assuming the default subscription.
5. Never write service principal secrets or client secrets into files, commit them, or print them back to the user — treat them as secrets even if they appear in command output you capture.

## Common Mistakes

- Attempting to drive `az login`'s interactive browser/device-code flow via Bash — it will hang waiting for input that can't be supplied.
- Assuming `az account show` succeeding once means the session is permanent — Azure CLI tokens expire; re-check before long-running operations.
- Silently switching the active subscription via `az account set` to make a command "work" without telling the user which subscription you're now targeting.
