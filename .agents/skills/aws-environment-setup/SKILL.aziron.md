---
name: aws-environment-setup
description: Use when a machine needs AWS CLI access configured before running AWS-facing automation, deployments, or infrastructure commands
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# AWS Environment Setup (Aziron)

## Overview

Configures AWS CLI v2 and a working credential chain (IAM user keys or AWS SSO) so subsequent AWS-facing commands (Terraform, CDK, `aws` deploy scripts) succeed on this machine. `aziron skill install aws-environment-setup` already ran the `binary:aws` precheck below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "aws" },
      "severity": "block",
      "install": "https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html",
      "docs": "https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-welcome.html",
      "setup": [
        {
          "id": "install-aws-cli",
          "label": "Install AWS CLI (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "awscli"]
        }
      ]
    },
    {
      "id": "aws-credentials",
      "label": "AWS credentials resolve to a valid identity",
      "check": {
        "kind": "command",
        "argv": ["aws", "sts", "get-caller-identity"]
      },
      "severity": "warn",
      "docs": "https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html",
      "setup": [
        {
          "id": "configure-aws",
          "label": "Run aws configure",
          "kind": "command",
          "argv": ["aws", "configure"]
        }
      ]
    }
  ]
}
```

The `aws-cli` prerequisite blocks install; `aws-credentials` only warns and offers the `aws configure` setup step interactively through `aziron skill install`'s prompt flow.

## Workflow

1. If the credential warning fired during install, run the offered setup step (`aws configure`) or `aws configure sso` for organizations using SSO, then re-run `aws sts get-caller-identity` to confirm.
2. Pin the session to the right profile: `export AWS_PROFILE=<profile>` or pass `--profile <profile>` explicitly.
3. Hand off to the specific AWS-facing skill/kit member you actually need (Terraform, ECS deploy, etc.) — this skill only establishes the base credential chain.
4. For CI runners installing this skill non-interactively, prefer OIDC role assumption over long-lived keys and set `AWS_PROFILE`/`AWS_ROLE_ARN` via the runner's secret store rather than `aws configure`.

## Common Mistakes

- Treating the `warn`-severity credential check as "done" — a warning means the skill installed, not that AWS calls will succeed yet.
- Credentials configured under one profile while `AWS_PROFILE` points at another — `get-caller-identity` silently succeeds under the wrong account.
- SSO sessions expire — commands start failing with `ExpiredToken` mid-session; re-run `aws sso login`, don't reconfigure from scratch.
