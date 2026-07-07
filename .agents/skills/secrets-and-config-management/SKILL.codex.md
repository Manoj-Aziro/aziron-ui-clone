---
name: secrets-and-config-management
description: Use when a service's secrets or configuration need to be centrally managed instead of hardcoded in source or CI config
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# Secrets and Config Management (Codex CLI)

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

Run `aws ssm`/`vault` commands through Codex's shell exec tool; edit source/CI files with `apply_patch` only to replace hardcoded values with a reference, never to write a secret's plaintext value into a tracked file. `aws configure`/`vault login` need interactive stdin or a browser and will not work inside the sandboxed, non-interactive exec.

1. If a hardcoded secret is found in source/CI, write it to the parameter store first: `aws ssm put-parameter --name "/myapp/prod/db_password" --value "<secret>" --type SecureString --key-id alias/aws/ssm`. If `aws sts get-caller-identity` fails, tell the user the exact command to run themselves outside the sandbox, then wait for confirmation.
2. Read it back to verify: `aws ssm get-parameter --name "/myapp/prod/db_password" --with-decryption --query Parameter.Value --output text` — do not echo the decrypted value back to the user; confirm success another way (exit code, redacted length).
3. Replace the hardcoded value in source/CI with a reference (parameter name/ARN), never the value itself, via `apply_patch`.
4. Scope IAM to `ssm:GetParameter`/`GetParametersByPath` on the specific path prefix — flag overly broad `ssm:*` grants encountered along the way.
5. If the team uses Vault instead, use the equivalent `vault kv put`/`vault kv get` commands — same rule about never echoing decrypted values, and the same "run login outside the sandbox" escalation for `vault login`.

## Common Mistakes

- Echoing a decrypted secret value in captured command output — treat it as a secret even in your own working output.
- Attempting to run `aws configure`/`vault login` inside the sandbox instead of asking the user to authenticate outside it.
- Leaving the hardcoded value in source/CI "for now" after writing it to SSM/Vault — the fix isn't done until the literal is replaced with a reference.
- Using `--type String` instead of `SecureString` for actual secrets.
