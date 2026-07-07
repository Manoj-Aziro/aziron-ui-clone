---
name: aws-environment-setup
description: Use when a machine needs AWS CLI access configured before running AWS-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# AWS Environment Setup (GitHub Copilot)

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

Run commands through the VS Code integrated terminal (Copilot's "Run in Terminal" tool), confirming each command with the user before execution.

1. Verify the CLI: `aws --version` — expect `aws-cli/2.x`. If missing, install via the OS package manager (`brew install awscli`, `apt install awscli`).
2. Check whether credentials already resolve: `aws sts get-caller-identity`. If it fails, ask the user to run `aws configure` or `aws configure sso` directly in the terminal panel — both require interactive secret entry or a browser SSO login that Copilot cannot complete on the user's behalf.
3. Once the user confirms setup is done, re-run `aws sts get-caller-identity` to verify before continuing with any AWS-facing task.
4. Respect an existing `AWS_PROFILE` env var or `--profile` flag already used in the workspace rather than assuming `default`.
5. Never surface AWS access keys in chat, code suggestions, or committed files — treat them as secrets even if visible in terminal output.

## Common Mistakes

- Trying to script `aws configure`'s prompts instead of asking the user to run it interactively — it will hang.
- Treating a one-time successful `get-caller-identity` as permanent — SSO tokens expire mid-session.
- Switching `AWS_PROFILE` to unblock a command without telling the user which account is now targeted.
