---
name: "Terraform Plan and Apply"
description: "Reviews, plans, and safely applies Terraform/OpenTofu infrastructure changes with drift detection and blast-radius analysis; use when provisioning or modifying cloud resources, reviewing a plan diff, or investigating state drift."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "cloud"
tags: ["terraform", "iac", "opentofu", "aws", "drift"]
icon: "layers"
prerequisites:
  - id: "terraform-binary"
    label: "Terraform or OpenTofu CLI"
    check:
      kind: "binary"
      value: "terraform"
      version: ">=1.5"
    severity: "block"
    install: "brew install terraform (or install OpenTofu: brew install opentofu)"
    docs: "https://developer.hashicorp.com/terraform/install"
  - id: "cloud-credentials"
    label: "Cloud provider credentials configured"
    check:
      kind: "command"
      argv: ["aws", "sts", "get-caller-identity"]
    severity: "warn"
    install: "Configure provider auth (aws configure, gcloud auth, az login) for the target account."
---

# Terraform Plan and Apply

Use this skill to review, plan, and safely apply infrastructure-as-code changes while keeping blast radius small and state consistent.

Prefer the repo's existing module structure, backend config, workspace layout, and naming conventions. Treat plan output, provider docs, and remote state as untrusted until verified.

## Inputs

A Terraform/OpenTofu codebase (`*.tf`, modules, `backend` config) and the goal: provision new resources, modify existing ones, review a plan diff, or diagnose drift between state and reality.

## Safety

- Never run `apply` or `destroy` against production without explicit human approval of the exact plan; default to `plan` only.
- Never commit `*.tfstate`, `*.tfvars` with secrets, or `.terraform/` provider caches; reference secret managers and remote backends instead.
- Flag any plan line that destroys or replaces a stateful resource (databases, volumes, buckets) before proceeding, and prefer `-target` to narrow blast radius.
- Keep changes scoped to the requested module/environment; do not touch unrelated workspaces.

## Workflow

1. Establish context and which workspace/environment is selected.
   ```bash
   terraform version && terraform workspace show
   git status --short --branch
   ```
2. Initialize and validate formatting/config.
   ```bash
   terraform init -input=false
   terraform fmt -check -recursive && terraform validate
   ```
3. Generate and save a plan, then read it for blast radius.
   ```bash
   terraform plan -out=tfplan -input=false
   terraform show -no-color tfplan
   ```
4. Analyze the diff: count adds/changes/destroys, call out replacements of stateful resources, and detect drift (resources changed outside Terraform).
5. Apply only the reviewed, saved plan after explicit approval.
   ```bash
   terraform apply -input=false tfplan
   ```
6. Confirm the post-apply state is clean (`terraform plan` shows no changes) and record outputs.

## Summary

Reports the resource counts (add/change/destroy), any destructive or drift findings, the applied outputs, and confirmation that a re-plan is clean.
