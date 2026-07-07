---
name: azure-environment-setup
description: Use when a machine needs Azure CLI access configured before running Azure-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# Azure Environment Setup (Aziron)

## Overview

Configures the Azure CLI (`az`) and an authenticated session (interactive login or service principal) so subsequent Azure-facing commands (Terraform, Bicep, `az deployment` scripts) succeed on this machine. `aziron skill install azure-environment-setup` already ran the `binary:az` precheck below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "az" },
      "severity": "block",
      "install": "https://learn.microsoft.com/en-us/cli/azure/install-azure-cli",
      "docs": "https://learn.microsoft.com/en-us/cli/azure/",
      "setup": [
        {
          "id": "install-az-cli",
          "label": "Install Azure CLI (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "azure-cli"]
        }
      ]
    },
    {
      "id": "az-credentials",
      "label": "Azure CLI session resolves to an active subscription",
      "check": {
        "kind": "command",
        "argv": ["az", "account", "show"]
      },
      "severity": "warn",
      "docs": "https://learn.microsoft.com/en-us/cli/azure/authenticate-azure-cli",
      "setup": [
        {
          "id": "az-login",
          "label": "Run az login",
          "kind": "command",
          "argv": ["az", "login"]
        }
      ]
    }
  ]
}
```

The `az-cli` prerequisite blocks install; `az-credentials` only warns and offers the `az login` setup step interactively through `aziron skill install`'s prompt flow.

## Workflow

1. If the credential warning fired during install, run the offered setup step (`az login`) or configure a service principal instead (`az login --service-principal -u <app-id> -p <secret-or-cert> --tenant <tenant-id>`), then re-run `az account show` to confirm.
2. Select the subscription you intend to target: `az account set --subscription <subscription-id-or-name>`.
3. Hand off to the specific Azure-facing skill/kit member you actually need (Terraform, AKS deploy, etc.) — this skill only establishes the base authenticated session.
4. For CI runners installing this skill non-interactively, prefer OIDC federated credentials over service principal secrets, and set `AZURE_CLIENT_ID`/`AZURE_TENANT_ID`/`AZURE_SUBSCRIPTION_ID` via the runner's secret store rather than `az login`.

## Common Mistakes

- Treating the `warn`-severity credential check as "done" — a warning means the skill installed, not that Azure calls will succeed yet.
- Multiple subscriptions under one tenant — `az login` succeeds but leaves the wrong subscription "current"; always follow with `az account set`.
- Service principal secrets left with no rotation policy — prefer OIDC federated credentials for CI runners.
