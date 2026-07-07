---
name: secrets-and-config-management
description: Use when a service's secrets or configuration need to be centrally managed instead of hardcoded in source or CI config
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# Secrets and Config Management (Claude Code)

## Overview

Stores secrets and configuration centrally in AWS Systems Manager Parameter Store (`SecureString` for secrets, `String` for plain config) and reads them back at deploy/runtime by reference, instead of hardcoding values in source or CI YAML. HashiCorp Vault is the equivalent alternative backend when a team needs dynamic/leased secrets or richer policy-based access — the same reference-by-name pattern applies there too.

## When to Use

- A hardcoded credential or connection string is found in source, a Dockerfile, or CI config and needs to move somewhere safe.
- A new service needs a place to read its config/secrets from at deploy or runtime.
- Rotating a credential and needing every consumer to pick up the new value without a code change.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "aws-cli",
      "label": "AWS CLI installed (worked example uses SSM Parameter Store as the secrets backend)",
      "check": {"kind": "binary", "value": "aws"},
      "severity": "warn",
      "install": "https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html",
      "docs": "https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html",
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

Use the Bash tool for `aws ssm`/`vault` commands, and Edit only to replace hardcoded values in app config/CI YAML with a reference — never to write a secret's plaintext value into a tracked file.

1. If a hardcoded secret is found in source/CI, write it to the parameter store first: `aws ssm put-parameter --name "/myapp/prod/db_password" --value "<secret>" --type SecureString --key-id alias/aws/ssm` (`--overwrite` to rotate). If `aws sts get-caller-identity` fails first, **stop and ask the user** to run `aws configure`/`aws configure sso` themselves — it needs interactive secret entry or a browser login the Bash tool cannot complete.
2. Read it back to verify: `aws ssm get-parameter --name "/myapp/prod/db_password" --with-decryption --query Parameter.Value --output text`. Do not print the decrypted value back into the conversation — confirm success by checking the command's exit code / a redacted length, not by echoing the secret.
3. Replace the hardcoded value in source/CI with a reference (parameter name/ARN), never the value itself.
4. Scope IAM to `ssm:GetParameter`/`GetParametersByPath` on the specific path prefix — flag overly broad `ssm:*` grants you encounter.
5. If the team uses Vault instead, use the equivalent `vault kv put`/`vault kv get` commands — same rule: never echo the decrypted value back to the user.

## Common Mistakes

- Printing a decrypted secret value into the chat/terminal output you show the user — treat it as a secret even in your own working output, not just in committed files.
- Attempting to drive `aws configure`'s interactive prompts via Bash — it will hang waiting for stdin.
- Leaving the hardcoded value in place "for now" after writing it to SSM/Vault — the fix isn't complete until the source/CI reference replaces the literal.
- Using `--type String` instead of `SecureString` for actual secrets.
