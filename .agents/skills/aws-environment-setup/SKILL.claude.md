---
name: aws-environment-setup
description: Use when a machine needs AWS CLI access configured before running AWS-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# AWS Environment Setup (Claude Code)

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

Use the Bash tool for every step below.

1. Verify the CLI: `aws --version` — expect `aws-cli/2.x`. If missing, install via the OS package manager (`brew install awscli`, `apt install awscli`).
2. Check whether credentials already resolve: `aws sts get-caller-identity`. If it fails, **stop and ask the user** to run `aws configure` or `aws configure sso` themselves in their own terminal — these prompts require typing a secret access key or completing a browser SSO login, which you cannot do through the Bash tool's non-interactive execution.
3. Once the user confirms they've configured credentials, re-run `aws sts get-caller-identity` to verify before proceeding with any AWS-facing command.
4. Respect an existing `AWS_PROFILE` env var or `--profile` flag already in use in the project rather than assuming `default`.
5. Never write AWS access keys into files, commit them, or print them back to the user — treat them as secrets even if they appear in command output you capture.

## Common Mistakes

- Attempting to drive `aws configure`'s interactive prompts via Bash — it will hang waiting for stdin. Always hand this step to the user.
- Assuming `aws sts get-caller-identity` succeeding once means the session is permanent — SSO tokens expire; re-check before long-running operations.
- Silently switching `AWS_PROFILE` to make a command "work" without telling the user which account you're now targeting.
