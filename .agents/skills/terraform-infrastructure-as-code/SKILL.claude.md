---
name: terraform-infrastructure-as-code
description: Use when cloud infrastructure needs to be provisioned or changed through Terraform code rather than manual console or CLI edits
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# Terraform Infrastructure as Code (Claude Code)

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

Use the Bash tool for every step below; use Read to inspect `.tf` files and Edit/Write only for the `.tf` source itself, never for `.tfstate`.

1. Run `terraform init`, then `terraform fmt -recursive` and `terraform validate` — these are safe, non-destructive, and fine to run without asking.
2. Run `terraform plan -out=tfplan` and capture the full output.
3. Show the complete plan output to the user — every create/change/destroy line, calling out any replace (`-/+`) or destroy (`-`) actions explicitly — and **get explicit confirmation before applying**. `terraform apply` can create real cloud spend or delete real resources; never run it autonomously just because the plan "looks safe."
4. Only after the user confirms, run `terraform apply tfplan` (the saved plan file, not a freshly computed one).
5. If `terraform apply` fails partway through, report the exact error and current state to the user rather than retrying blindly — partial applies can leave infrastructure in a mixed state.

## Common Mistakes

- Running `terraform apply` (even `apply tfplan`) without first showing the plan to the user and getting confirmation — this is the one step in this workflow that must never be autonomous.
- Truncating or summarizing away destroy/replace lines when presenting the plan — the user needs to see those explicitly, not just a resource count.
- Re-running `terraform plan` fresh instead of using the saved `tfplan` when applying — defeats the point of reviewing a specific plan.
- Editing `.tfstate` directly with Edit/Write — always go through `terraform state` subcommands.
