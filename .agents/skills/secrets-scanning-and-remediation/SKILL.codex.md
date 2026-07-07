---
name: secrets-scanning-and-remediation
description: Use when a repository may contain committed secrets or credentials that need detection and rotation
category: security
kit: security-engineer
role: Security Engineer
provider: codex
---

# Secrets Scanning & Remediation (Codex CLI)

## Overview

Scans a repository's working tree and full commit history for committed secrets with `gitleaks`, triages each match, rotates the underlying credential at its source system, and — only if the repo's exposure genuinely warrants it — rewrites git history with team coordination.

## When to Use

- A secret (API key, private key, password, connection string, cloud access key) was accidentally committed and may still be reachable in history even if the current file was fixed.
- Onboarding a repo to secrets scanning for the first time and establishing a baseline.
- A leaked-credential alert came from GitHub/GitLab secret scanning, a bug bounty report, or a teammate noticing a hardcoded key in a PR diff.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (for history inspection and any later rewrite)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "gitleaks",
      "label": "gitleaks installed for secret detection",
      "check": {"kind": "binary", "value": "gitleaks"},
      "severity": "warn",
      "install": "https://github.com/gitleaks/gitleaks#installing",
      "docs": "https://github.com/gitleaks/gitleaks",
      "setup": [
        {"id": "install-gitleaks", "label": "Install gitleaks via Homebrew", "kind": "command", "argv": ["brew", "install", "gitleaks"]}
      ]
    }
  ]
}
```

## Workflow

Run scanning and git commands through Codex's sandboxed shell exec tool. Credential rotation happens in a third-party console (cloud IAM, database admin, provider dashboard) that is unreachable from the sandbox — escalate that step to the user outside the sandbox and wait for confirmation.

1. Scan history and working tree: `gitleaks detect --source . --report-format json --report-path gitleaks-report.json -v`.
2. Read `gitleaks-report.json` via exec and triage each match: real live secret, test fixture/false positive, or ambiguous. For false positives, propose a scoped `.gitleaks.toml` allowlist entry and confirm with the user it's genuinely non-sensitive before adding it via `apply_patch`.
3. For every real secret, tell the user exactly which credential leaked (never echo the secret value itself back in exec output you relay) and have them rotate it at the source outside the sandbox. Do not treat the finding as remediated until the user confirms rotation.
4. Once rotation is confirmed, update the non-secret plumbing (env var names, CI variable references) via `apply_patch` — never write the actual new secret value into a tracked file.
5. Discuss with the user whether history needs rewriting given the repo's real exposure. Only run `git filter-repo`/BFG or `git push --force` via exec after the user explicitly confirms — these are irreversible for anyone who already has a clone, and force-push may itself be blocked by the sandbox's network policy, requiring the user to run it outside Codex.
6. After a rewrite, tell the user every clone holder must re-clone, not pull/rebase.
7. Suggest wiring this scanner into a pre-commit hook or CI gate so this class of secret is caught before commit next time.

## Common Mistakes

- Marking a leaked secret "remediated" after scrubbing git history but before confirming rotation happened at the source.
- Running `git filter-repo` or `git push --force` via exec without pausing for explicit user confirmation.
- Relaying a discovered secret value back to the user in plain conversation text or writing it into a new file "for reference."
- Adding a `.gitleaks.toml` allowlist entry unilaterally instead of confirming the flagged string is genuinely non-sensitive.
- Scanning only `HEAD` or the current PR diff instead of full history.
