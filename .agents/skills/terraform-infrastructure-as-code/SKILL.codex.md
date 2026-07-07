---
name: terraform-infrastructure-as-code
description: Use when cloud infrastructure needs to be provisioned or changed through Terraform code rather than manual console or CLI edits
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# Terraform Infrastructure as Code (Codex CLI)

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

Run commands through Codex's shell exec tool. `terraform init`/`plan` need network access to reach the state backend and provider registries — if the sandbox's network policy blocks this, escalate for approval rather than silently failing.

1. Run `terraform init`, then `terraform fmt -recursive` and `terraform validate`.
2. Run `terraform plan -out=tfplan` and capture the full output.
3. Present the complete plan to the user, explicitly calling out any replace (`-/+`) or destroy (`-`) actions, and **request approval before applying** — `terraform apply` is a write action against real infrastructure and must go through Codex's approval flow like any other consequential, irreversible command, not run automatically after a clean plan.
4. Once approved, run `terraform apply tfplan` (the saved plan, not a fresh one).
5. If the apply fails partway through, report the exact error and current state rather than retrying — a partial apply needs human triage.

## Common Mistakes

- Treating `terraform apply` as safe to auto-approve because `plan` succeeded — it still needs explicit human approval given its real-world effect.
- Letting sandbox network restrictions silently turn a `terraform plan` failure into a false "no changes" result — check the actual error before trusting the output.
- Re-planning at apply time instead of applying the saved `tfplan`.
- Hand-editing `.tfstate` instead of using `terraform state` subcommands.
