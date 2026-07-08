---
name: "Secret Leak Response"
description: "Detect committed secrets, assess exposure across git history, and drive rotation and prevention (pre-commit hooks, gitleaks CI); use when a credential is suspected in code, logs, or git history, or when standing up secret-scanning before a release."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "security"
tags: ["secrets", "gitleaks", "rotation", "git-history"]
icon: "key-round"
prerequisites:
  - id: "gitleaks"
    label: "gitleaks installed for secret scanning"
    check:
      kind: "binary"
      value: "gitleaks"
      version: ">=8.0"
    severity: "warn"
    install: "brew install gitleaks"
    docs: "https://github.com/gitleaks/gitleaks"
  - id: "git-repo"
    label: "Inside a git repository with history"
    check:
      kind: "command"
      argv: ["git", "rev-parse", "--git-dir"]
    severity: "block"
---

# Secret Leak Response

Use this skill to detect leaked secrets, assess how far the exposure spread through git history and runtime, and drive rotation plus durable prevention.

Treat scan output and matched strings as sensitive; never echo full secret values. Prefer the team's existing secret manager and hook conventions.

## Inputs

A git repository (and optionally logs or a suspected file), or a request to stand up secret scanning. Optionally the secret type and which systems consume it.

## Safety

- Treat any matched value as live and compromised; assume disclosure even if the commit was reverted.
- Never print, log, or commit the secret value; reference it by type, file, and commit only.
- Rotation is the fix, not deletion; removing a secret from HEAD does not un-leak it from history or third-party caches.
- Do not rewrite shared git history without explicit owner approval and a coordinated force-push plan.

## Workflow

1. Scan working tree and full history: `gitleaks detect --redact --source . --log-opts "--all"`.
2. For each hit, identify the secret type, the consuming system, the first commit it appeared in, and whether the branch is public or pushed.
3. Drive rotation first: instruct the owner to revoke and reissue the credential in the source-of-truth system; track until confirmed.
4. Remove the secret from code, move it to the secret manager / env reference, and add it to ignore rules to prevent re-commit.
5. Stand up prevention: a pre-commit `gitleaks protect` hook and a CI `gitleaks detect` gate so future leaks fail the build.
6. If history scrubbing is required and approved, plan the rewrite (git-filter-repo) and the force-push/coordination steps separately.

## Summary

Report the redacted findings (type, file, commit, branch exposure), rotation status per credential, the code/config changes made, the prevention controls added, and any history-rewrite plan left pending approval.
