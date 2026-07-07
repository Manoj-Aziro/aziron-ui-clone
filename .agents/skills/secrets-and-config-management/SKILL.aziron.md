---
name: secrets-and-config-management
description: Use when a service's secrets or configuration need to be centrally managed instead of hardcoded in source or CI config
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# Secrets and Config Management (Aziron)

## Overview

Stores secrets and configuration centrally in AWS Systems Manager Parameter Store (`SecureString` for secrets, `String` for plain config) and reads them back at deploy/runtime by reference, instead of hardcoding values in source or CI YAML. HashiCorp Vault is the equivalent alternative backend when a team needs dynamic/leased secrets or richer policy-based access — the same reference-by-name pattern applies there too. `aziron skill install secrets-and-config-management` already ran the `binary:aws`/`aws sts get-caller-identity` prechecks below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "aws" },
      "severity": "warn",
      "install": "https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html",
      "docs": "https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html",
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

Both checks only warn and offer setup steps interactively through `aziron skill install`'s prompt flow — SSM is this skill's worked example backend, not the only valid one; a Vault-standardized team won't have `aws` installed at all, which is expected.

## Workflow

1. If either warning fired during install, run the offered setup step (`aws configure`) or confirm the team actually uses Vault instead, in which case these AWS prechecks don't apply — proceed with `vault` commands per the Vault pattern below.
2. Write a secret: `aws ssm put-parameter --name "/myapp/prod/db_password" --value "<secret>" --type SecureString --key-id alias/aws/ssm` (`--overwrite` to rotate).
3. Read it back, decrypting in the same call: `aws ssm get-parameter --name "/myapp/prod/db_password" --with-decryption --query Parameter.Value --output text`.
4. Reference parameters by name from app config/CI, never by pasted value; scope IAM to `ssm:GetParameter`/`GetParametersByPath` on the specific path prefix.
5. Vault equivalent: `vault kv put secret/myapp/prod db_password=<secret>` to write, `vault kv get -field=db_password secret/myapp/prod` to read.
6. For CI runners installing this skill non-interactively, grant the runner's role/service-account scoped `ssm:GetParameter` access (or a Vault AppRole/JWT auth method) rather than running `aws configure` interactively.

## Common Mistakes

- Treating the `warn`-severity AWS checks as blocking when the team actually uses Vault — these prechecks exist to help the common case, not to gate every backend.
- Pasting a secret's plaintext value into CI YAML "just this once" instead of writing it to SSM/Vault first.
- Using `--type String` instead of `SecureString` for actual secrets.
- Granting broad `ssm:*` instead of scoping to the specific parameter path prefix the service needs.
