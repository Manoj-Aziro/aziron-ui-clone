---
name: aws-environment-setup
description: Use when a machine needs AWS CLI access configured before running AWS-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# AWS Environment Setup (Codex CLI)

## Overview

Configures AWS CLI v2 and a working credential chain (IAM user keys or AWS SSO) so subsequent AWS-facing commands (Terraform, CDK, `aws` deploy scripts) succeed on this machine.

## When to Use

- A fresh machine or CI runner needs to call AWS APIs for the first time.
- `aws sts get-caller-identity` fails or credentials aren't configured yet.
- Switching between multiple AWS accounts/profiles for different environments.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "aws-cli",
      "label": "AWS CLI v2 installed",
      "check": {"kind": "binary", "value": "aws"},
      "severity": "block",
      "install": "https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html",
      "docs": "https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-welcome.html",
      "setup": [
        {"id": "install-aws-cli", "label": "Install AWS CLI (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "awscli"]}
      ]
    },
    {
      "id": "aws-credentials",
      "label": "AWS credentials resolve to a valid identity",
      "check": {"kind": "command", "argv": ["aws", "sts", "get-caller-identity"]},
      "severity": "warn",
      "docs": "https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html",
      "setup": [
        {"id": "configure-aws", "label": "Run aws configure", "kind": "command", "argv": ["aws", "configure"]}
      ]
    }
  ]
}
```

## Workflow

Run commands through Codex's shell exec tool. `aws configure`/`aws configure sso` require interactive stdin and a browser for SSO — these will not work inside Codex's sandboxed, non-interactive exec and must be escalated to the user or run outside the sandbox.

1. Verify the CLI: `aws --version` — expect `aws-cli/2.x`. If missing, install via the OS package manager (`brew install awscli`, `apt install awscli`).
2. Check whether credentials already resolve: `aws sts get-caller-identity`. If it fails, tell the user the exact command to run themselves (`aws configure` or `aws configure sso`) outside the sandbox, then wait for confirmation.
3. Re-run `aws sts get-caller-identity` after the user confirms setup, before issuing any AWS-facing command.
4. Respect an existing `AWS_PROFILE` env var or `--profile` flag already set in the environment rather than assuming `default`.
5. Never write AWS access keys into files you create or echo them back — treat them as secrets even if visible in captured command output.

## Common Mistakes

- Attempting to run `aws configure` inside the sandboxed exec tool — it will hang or fail waiting for input that can't be supplied.
- Treating a single successful `get-caller-identity` as permanent — SSO tokens expire mid-session; re-check before long-running operations.
- Switching `AWS_PROFILE` to unblock a command without telling the user which account is now targeted.
