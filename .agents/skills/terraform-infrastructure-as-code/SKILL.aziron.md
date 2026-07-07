---
name: terraform-infrastructure-as-code
description: Use when cloud infrastructure needs to be provisioned or changed through Terraform code rather than manual console or CLI edits
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# Terraform Infrastructure as Code (Aziron)

## Overview

Runs the standard Terraform loop — init, format/validate, plan, review, apply — against a remote state backend so infrastructure changes are reviewable, reproducible, and reversible instead of hand-edited in a cloud console. `aziron skill install terraform-infrastructure-as-code` already ran the `binary:terraform` precheck below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "terraform" },
      "severity": "block",
      "install": "https://developer.hashicorp.com/terraform/install",
      "docs": "https://developer.hashicorp.com/terraform/docs",
      "setup": [
        {
          "id": "install-terraform",
          "label": "Install Terraform (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "terraform"]
        }
      ]
    }
  ]
}
```

The CLI check blocks install — there is no Terraform workflow without the binary present. Cloud credentials for the target provider are handled by that provider's own environment-setup skill (`aws-environment-setup`, `azure-environment-setup`, `gcp-environment-setup`), installed separately.

## Workflow

1. Confirm the relevant cloud-provider environment-setup skill already ran (`aws-environment-setup`, `azure-environment-setup`, or `gcp-environment-setup`) — Terraform needs working provider credentials, which this skill does not configure.
2. Initialize: `terraform init` — configures the remote state backend (S3+DynamoDB, GCS, Azure Blob, or Terraform Cloud); avoid local state for anything shared.
3. Format and validate: `terraform fmt -recursive` then `terraform validate`.
4. Plan and save: `terraform plan -out=tfplan` — review every create/change/destroy line, especially replace (`-/+`) and destroy (`-`) actions.
5. Apply the saved plan, not a fresh one: `terraform apply tfplan`.
6. Commit `.tf` files and `.terraform.lock.hcl`; never commit `.tfstate` or `.tfvars` files containing secrets.

## Common Mistakes

- Running this skill before the cloud provider's credential skill — `terraform init`/`plan` will fail with authentication errors that look unrelated to Terraform itself.
- Running `terraform apply` without a saved plan file — state may have drifted between plan and apply.
- Using local state for shared infrastructure — no locking, no team visibility, easy to lose.
- Editing `.tfstate` by hand instead of `terraform state mv`/`rm`/`import`.
