---
name: azure-environment-setup
description: Use when a machine needs Azure CLI access configured before running Azure-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# Azure Environment Setup (GitHub Copilot)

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

Run commands through the VS Code integrated terminal (Copilot's "Run in Terminal" tool), confirming each command with the user before execution.

1. Verify the CLI: `az --version` — expect an `azure-cli` version line. If missing, install via the OS package manager (`brew install azure-cli`, `apt` via Microsoft's package repo).
2. Check whether a session already resolves: `az account show`. If it fails, ask the user to run `az login` or supply service principal credentials directly in the terminal panel — both require a browser or manual code entry that Copilot cannot complete on the user's behalf.
3. Once the user confirms setup is done, re-run `az account show`, then select the subscription: `az account set --subscription <subscription-id-or-name>`.
4. Respect an existing `AZURE_SUBSCRIPTION_ID` or `--subscription` already used in the workspace rather than assuming the default subscription.
5. Never surface service principal secrets or client secrets in chat, code suggestions, or committed files — treat them as secrets even if visible in terminal output.

## Common Mistakes

- Trying to script `az login`'s interactive browser/device-code prompts instead of asking the user to run it — it will hang.
- Treating a one-time successful `az account show` as permanent — Azure CLI tokens expire mid-session.
- Switching the active subscription via `az account set` to unblock a command without telling the user which subscription is now targeted.
