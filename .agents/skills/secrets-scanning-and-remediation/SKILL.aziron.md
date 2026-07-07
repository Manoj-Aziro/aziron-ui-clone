---
name: secrets-scanning-and-remediation
description: Use when a repository may contain committed secrets or credentials that need detection and rotation
category: security
kit: security-engineer
role: Security Engineer
provider: aziron
---

# Secrets Scanning & Remediation (Aziron)

## Overview

Scans a repository's working tree and full commit history for committed secrets with `gitleaks`, triages each match, rotates the underlying credential at its source system, and — only if the repo's exposure genuinely warrants it — rewrites git history with team coordination. `aziron skill install secrets-scanning-and-remediation` already ran the `git`/`gitleaks` prechecks below before this skill was deployed.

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

The `gitleaks` prerequisite only warned at install — if it failed, re-run the offered `brew install gitleaks` setup step, or swap in `trufflehog`/a vendor scanner; the triage/rotation/rewrite steps below apply regardless of scanner.

## Workflow

1. Scan history and working tree: `gitleaks detect --source . --report-format json --report-path gitleaks-report.json -v`. This walks every commit, not just `HEAD`.
2. Triage every match: real live secret, test fixture/false positive (add a scoped `.gitleaks.toml` allowlist entry), or ambiguous (treat as real until a human with source-system access confirms otherwise).
3. **Rotate the credential at its source first** — generate a new key/password/token in the issuing system and revoke the old one. This is the step that actually neutralizes the leak.
4. Update every consumer of the rotated credential (env vars, secrets manager, CI variables) and confirm the dependent service works before fully revoking the old value.
5. Decide whether history needs rewriting based on the repo's actual clone/visibility footprint — rotation in step 3 is what matters regardless of this decision.
6. If rewriting: coordinate with the team first, use `git filter-repo` (or BFG for large repos), force-push, and have every clone holder re-clone rather than pull/rebase.
7. Add the pattern to the org's ongoing secrets-scanning gate (pre-commit hook or CI check) so this class of secret is caught before commit next time.

## Common Mistakes

- Rewriting git history and considering the incident closed without ever rotating the actual credential.
- Treating a private repo as "not really exposed" — CI logs, forks, cached clones, and past collaborators with access all count as exposure.
- Force-pushing a history rewrite without warning the team first.
- Adding an allowlist entry without confirming it's genuinely a non-sensitive fixture.
- Scanning only `HEAD` or the current PR diff instead of full history.
