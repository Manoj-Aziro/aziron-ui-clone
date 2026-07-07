---
name: secrets-and-config-management
description: Use when a service's secrets or configuration need to be centrally managed instead of hardcoded in source or CI config
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# Secrets and Config Management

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

Both checks only warn: SSM is this skill's worked example backend, not the only valid one — a team standardized on HashiCorp Vault instead won't have `aws` installed at all, and that's fine (see Workflow for the Vault equivalent).

## Workflow

1. Store a secret centrally instead of hardcoding it: `aws ssm put-parameter --name "/myapp/prod/db_password" --value "<secret>" --type SecureString --key-id alias/aws/ssm` (add `--overwrite` to rotate an existing value).
2. Store non-secret config the same way with `--type String` (or `StringList`) so config and secrets live in one place with consistent access control.
3. Read it back at deploy/runtime, decrypting in the same call: `aws ssm get-parameter --name "/myapp/prod/db_password" --with-decryption --query Parameter.Value --output text`.
4. Reference parameters by name from app config or CI, never by pasted value — e.g. an ECS task definition's `secrets:` block pointing at the parameter ARN, or a CI step that fetches the value into an env var at job start and never echoes it.
5. Scope IAM access narrowly: grant `ssm:GetParameter`/`GetParametersByPath` on the specific `/myapp/prod/*` path, not `ssm:*` on `*`.
6. For teams using HashiCorp Vault instead: the same pattern applies with `vault kv put secret/myapp/prod db_password=<secret>` to write and `vault kv get -field=db_password secret/myapp/prod` to read — Vault adds dynamic/leased secrets and richer policy-based access if SSM's flat parameter model isn't enough.

## Common Mistakes

- Pasting a secret's plaintext value into a CI YAML file "just this once" — it's in git history permanently the moment it's committed; write it to SSM/Vault first, reference it by name.
- Using `--type String` for actual secrets — anyone with read access to the parameter (and CloudTrail logs, and the console) sees plaintext; always `SecureString` for anything sensitive.
- Forgetting `--with-decryption` on `get-parameter` — the call succeeds but returns the encrypted ciphertext blob instead of the usable value.
- Granting broad `ssm:*` IAM permissions instead of scoping to the specific parameter path prefix the service actually needs.
