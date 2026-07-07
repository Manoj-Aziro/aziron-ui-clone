---
name: azure-environment-setup
description: Use when a machine needs Azure CLI access configured before running Azure-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# Azure Environment Setup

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

The `az-cli` check blocks (no point continuing without `az` installed); the `az-credentials` check only warns, since login is commonly finished interactively after install.

## Workflow

1. Verify the CLI: `az --version` — expect an `azure-cli` version line. If missing, install via the OS package manager (`brew install azure-cli`, `apt` via Microsoft's package repo, or the official MSI/installer).
2. Authenticate:
   - Interactive user login (local/dev): `az login` — opens a browser for interactive or device-code auth.
   - Service principal (CI/automation): `az login --service-principal -u <app-id> -p <secret-or-cert> --tenant <tenant-id>`.
3. Select the subscription you intend to target: `az account set --subscription <subscription-id-or-name>`.
4. Confirm identity and active subscription: `az account show` — should return `id`, `name`, `tenantId`, `user` for the expected subscription.
5. For CI runners, prefer OIDC federated credentials (`azure/login` GitHub Action with `client-id`/`tenant-id`/`subscription-id`, no stored secret) over long-lived service principal secrets.

## Common Mistakes

- Multiple subscriptions under one tenant — `az login` succeeds but leaves the wrong subscription "current"; always follow with `az account set --subscription`.
- Service principal secrets committed to CI config or created with no expiry — rotate them or replace with OIDC federated credentials.
- Confusing `az account show` (the CLI's own session) with the credentials an SDK or Terraform's `azurerm` provider uses — some tools read `ARM_*` environment variables independently of `az login`.
