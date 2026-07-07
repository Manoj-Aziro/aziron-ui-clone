---
name: aws-environment-setup
description: Use when a machine needs AWS CLI access configured before running AWS-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# AWS Environment Setup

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

The CLI check blocks (no point continuing without `aws` installed); the credential check only warns, since credentials are commonly finished interactively after install.

## Workflow

1. Verify the CLI: `aws --version` — expect `aws-cli/2.x`. If missing, install via the OS package manager (`brew install awscli`, `apt install awscli`, or the official installer).
2. Authenticate:
   - IAM user (simple, single account): `aws configure` — prompts for access key, secret key, default region, output format.
   - AWS SSO (preferred for organizations with multiple accounts): `aws configure sso`, then `aws sso login --profile <profile>`.
3. Confirm identity: `aws sts get-caller-identity` — should return `Account`, `UserId`, `Arn` for the expected account.
4. Pin the session to the right profile: `export AWS_PROFILE=<profile>` or pass `--profile <profile>` explicitly on each command.
5. For CI runners, prefer OIDC role assumption (e.g. `aws-actions/configure-aws-credentials` in GitHub Actions) over long-lived access keys.

## Common Mistakes

- Credentials configured under one profile while `AWS_PROFILE` still points at another — `get-caller-identity` silently succeeds under the wrong account.
- Long-lived IAM access keys left on a CI runner instead of short-lived OIDC roles — rotate or eliminate these.
- SSO sessions expire — commands start failing with `ExpiredToken` mid-session; re-run `aws sso login`, don't reconfigure from scratch.
