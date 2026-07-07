---
name: secrets-scanning-and-remediation
description: Use when a repository may contain committed secrets or credentials that need detection and rotation
category: security
kit: security-engineer
role: Security Engineer
provider: claude
---

# Secrets Scanning & Remediation (Claude Code)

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

Use the Bash tool for scanning and git operations. Credential rotation happens in a third-party console (AWS IAM, database admin panel, provider dashboard) that you cannot drive through Bash — **stop and hand that step to the user**. Treat `git filter-repo`/BFG history rewrites and force-push as destructive operations requiring explicit user confirmation before you run them.

1. Scan history and working tree: `gitleaks detect --source . --report-format json --report-path gitleaks-report.json -v`.
2. Read `gitleaks-report.json` and triage each match: real live secret, test fixture/false positive, or ambiguous. For false positives, propose a scoped `.gitleaks.toml` allowlist entry (regex + path glob) and confirm with the user it's genuinely non-sensitive before adding it.
3. For every real secret, tell the user exactly which credential leaked (system, key identifier — never print the secret value itself back into the conversation) and ask them to rotate it at the source now. **Do not consider the finding remediated until the user confirms rotation is done** — nothing you can do in this session revokes a cloud credential.
4. Once the user confirms rotation, help update the non-secret plumbing (env var names, CI variable references, secrets-manager keys) they point you to — never write the new secret value into a file yourself if the user pastes it to you; direct them to the project's secrets manager instead.
5. Discuss with the user whether history needs rewriting given the repo's actual exposure. If yes, confirm explicitly before running `git filter-repo`/BFG or any `git push --force` — these rewrite shared history and are not reversible for anyone who already pulled.
6. After a rewrite, tell the user every clone holder must re-clone, not pull/rebase, and that force-pushing to a shared branch needs team coordination beyond this session.
7. Suggest adding this scanner to a pre-commit hook or CI gate so the same class of secret is caught before commit next time.

## Common Mistakes

- Marking a leaked secret "remediated" after scrubbing git history but before confirming with the user that rotation actually happened at the source.
- Running `git filter-repo` or `git push --force` without pausing for explicit user confirmation — these are irreversible for anyone who already has a clone.
- Echoing a discovered secret value back into chat output or writing it into a new file "for reference" — treat every match as live and sensitive.
- Adding a `.gitleaks.toml` allowlist entry unilaterally instead of confirming with the user that the flagged string is genuinely a non-sensitive fixture.
- Scanning only `HEAD` or the current PR diff instead of full history with `gitleaks detect`.
