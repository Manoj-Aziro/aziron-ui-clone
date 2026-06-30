---
name: "Secret and Credential Rotation"
description: "Rotates secrets, API keys, and certificates across a secret manager and consuming workloads with zero-downtime overlap and revocation; use when a credential is expiring or leaked, during scheduled rotation, or when onboarding a new managed secret."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "security"
tags: ["secrets", "rotation", "vault", "credentials", "security"]
icon: "key-round"
prerequisites:
  - id: "secret-cli"
    label: "Secret manager CLI (Vault example)"
    check:
      kind: "binary"
      value: "vault"
      version: ">=1.14"
    severity: "warn"
    install: "Install your secret manager CLI (vault, aws, gcloud, az) for the backing store."
    docs: "https://developer.hashicorp.com/vault/install"
  - id: "secret-auth"
    label: "Authenticated to the secret manager"
    check:
      kind: "env"
      value: "VAULT_ADDR"
    severity: "warn"
    install: "Export VAULT_ADDR (or equivalent endpoint) and authenticate before rotating."
---

# Secret and Credential Rotation

Use this skill to rotate secrets, API keys, and TLS certificates across the secret manager and every consuming workload with zero-downtime overlap and verified revocation.

Prefer the org's existing secret paths, naming, and injection mechanism (CSI driver, env, mounted files). Treat any secret value as sensitive — never log, echo, or paste it.

## Inputs

The secret identifier/path, the consuming workloads, and the reason: scheduled rotation, expiry, suspected leak, or onboarding a new managed secret.

## Safety

- Never print, log, or commit a secret value, old or new; operate by reference and confirm only metadata (version, path, expiry).
- Use dual-secret overlap — provision the new credential and roll consumers before revoking the old one; never revoke first.
- Revoking or deleting the active credential requires explicit human approval and a confirmed rollback path.
- Keep the blast radius to the named secret and its consumers; do not touch unrelated paths or policies.

## Workflow

1. Inventory the secret and every consumer that reads it (workloads, pipelines, cron jobs) before changing anything.
   ```bash
   vault kv metadata get secret/data/<path>
   ```
2. Generate and store the new version, keeping the old one live (overlap window).
   ```bash
   vault kv put secret/data/<path> value=@/dev/stdin   # value piped, never echoed
   ```
3. Roll consumers onto the new version (restart pods, refresh CSI mounts, re-deploy pipelines) and confirm each reads the new value.
   ```bash
   kubectl -n <ns> rollout restart deploy/<name> && kubectl -n <ns> rollout status deploy/<name>
   ```
4. Verify the application is healthy and authenticating with the new credential against live endpoints.
5. Revoke the old credential only after all consumers are confirmed migrated and an approval is given.
   ```bash
   vault kv destroy -versions=<old> secret/data/<path>
   ```
6. Record the rotation in the audit log with timestamp, version, and operator — without the value.

## Summary

Reports the secret rotated (by reference), the consumers migrated, health verification of the new credential, confirmation the old one is revoked, and the audit entry written.
