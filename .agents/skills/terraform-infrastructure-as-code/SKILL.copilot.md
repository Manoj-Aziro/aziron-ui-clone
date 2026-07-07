---
name: terraform-infrastructure-as-code
description: Use when cloud infrastructure needs to be provisioned or changed through Terraform code rather than manual console or CLI edits
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# Terraform Infrastructure as Code (GitHub Copilot)

## Overview

Runs the standard Terraform loop — init, format/validate, plan, review, apply — against a remote state backend so infrastructure changes are reviewable, reproducible, and reversible instead of hand-edited in a cloud console.

## When to Use

- New infrastructure (network, compute, managed services) needs to be provisioned or changed.
- An existing `.tf` change needs to be reviewed and applied safely.
- `terraform plan` shows unexpected drift and someone needs to reconcile code vs. reality before touching anything.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "terraform-cli",
      "label": "Terraform CLI installed",
      "check": {"kind": "binary", "value": "terraform"},
      "severity": "block",
      "install": "https://developer.hashicorp.com/terraform/install",
      "docs": "https://developer.hashicorp.com/terraform/docs",
      "setup": [
        {"id": "install-terraform", "label": "Install Terraform (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "terraform"]}
      ]
    }
  ]
}
```

## Workflow

Run commands through the VS Code integrated terminal ("Run in Terminal"). Editing `.tf` files is fine as normal code edits; treat `terraform apply` as a separate, gated step.

1. Run `terraform init`, then `terraform fmt -recursive` and `terraform validate` in the terminal.
2. Run `terraform plan -out=tfplan` and show the full plan output in chat, calling out any replace (`-/+`) or destroy (`-`) actions explicitly.
3. **Ask the user to confirm before applying** — do not run `terraform apply` as a follow-on action just because the plan looks clean; real cloud resources and spend are on the line.
4. Once confirmed, run `terraform apply tfplan` (the saved plan file) in the terminal.
5. If the apply fails partway through, report the exact error and stop — don't retry blindly; a partial apply can leave infrastructure in a mixed state that needs human triage.

## Common Mistakes

- Running `terraform apply` right after a clean `plan` without pausing for the user's go-ahead.
- Summarizing the plan output instead of showing destroy/replace lines verbatim — the user needs to see exactly what will be destroyed.
- Re-planning at apply time instead of applying the saved `tfplan`.
- Hand-editing `.tfstate` instead of using `terraform state` subcommands.
