---
name: terraform-infrastructure-as-code
description: Use when cloud infrastructure needs to be provisioned or changed through Terraform code rather than manual console or CLI edits
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# Terraform Infrastructure as Code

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

The CLI check blocks — there is no Terraform workflow without the binary present; cloud credentials for the target provider are handled by that provider's own environment-setup skill (e.g. `aws-environment-setup`, `azure-environment-setup`, `gcp-environment-setup`).

## Workflow

1. Initialize the working directory: `terraform init` — downloads providers/modules and configures the backend. Use a remote state backend (S3+DynamoDB, GCS, Azure Blob, or Terraform Cloud) for anything beyond a solo experiment; never rely on local `terraform.tfstate` for shared infrastructure.
2. Format and validate before planning: `terraform fmt -recursive` then `terraform validate` — catches syntax/style issues before they show up mid-plan or in CI.
3. Generate a plan: `terraform plan -out=tfplan` — read every resource create/change/destroy line in the output, especially any `-/+` (replace) or bare `-` (destroy) actions.
4. Apply the exact reviewed plan, not a fresh one: `terraform apply tfplan`. Re-planning at apply time can diverge from what was reviewed if remote state changed in between.
5. For anything destructive or broad, run `terraform plan -destroy` (or `-target=<resource>` to scope a plan) explicitly and get a second reviewer before applying.
6. Commit `.tf` files and the dependency lockfile (`.terraform.lock.hcl`) to version control; never commit `.tfstate` or `.tfvars` files containing secrets.

## Common Mistakes

- Running `terraform apply` without a saved plan file — a plan computed fresh at apply time can differ from what was reviewed (drift, a concurrent apply from someone else).
- Using local state for anything beyond a personal experiment — no locking, no team visibility, and it's easy to lose the state file entirely.
- Skipping `terraform fmt`/`validate` and catching issues only in CI, or worse, mid-`apply`.
- Editing `.tfstate` by hand instead of `terraform state mv`/`rm`/`import` — manual edits corrupt state and orphan real resources.
