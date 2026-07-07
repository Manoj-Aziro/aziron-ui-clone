---
name: secrets-scanning-and-remediation
description: Use when a repository may contain committed secrets or credentials that need detection and rotation
category: security
kit: security-engineer
role: Security Engineer
---

# Secrets Scanning & Remediation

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

The `gitleaks` check only warns — some teams use `trufflehog` or a vendor-managed scanner instead; the triage/rotation/history-rewrite steps below are the same regardless of scanner.

## Workflow

1. Scan history and working tree: `gitleaks detect --source . --report-format json --report-path gitleaks-report.json -v`. This walks every commit, not just `HEAD`, so a secret fixed in a later commit still surfaces.
2. Triage every match in `gitleaks-report.json`:
   - **Real, live secret** — proceed to remediation below immediately; treat it as compromised the moment it landed in git, regardless of repo visibility.
   - **Test fixture / clearly fake placeholder** (e.g. `sk_test_...` from a payment provider's own documented test keys) — confirm it's genuinely non-sensitive, then add a scoped allowlist entry so it stops firing, e.g. in `.gitleaks.toml`:
     ```toml
     [allowlist]
     description = "Documented test-mode fixtures, not real credentials"
     regexes = ['''sk_test_[0-9a-zA-Z]{24}''']
     paths = ['''tests/fixtures/.*''']
     ```
   - **Ambiguous** — treat as real until a human with access to the source system (cloud console, secrets manager, provider dashboard) confirms otherwise.
3. **Rotate the credential at its source first** — generate a new key/password/token in the system that issued it (AWS IAM, database, third-party API dashboard) and revoke the old one. This is the step that actually neutralizes the leak; nothing you do to the git repo matters if the old credential still works.
4. Update every place the rotated credential is actually consumed (env vars, secrets manager, CI variables) and confirm the dependent service still works with the new value before revoking the old one entirely.
5. Decide whether history needs rewriting: if the repo is public, or private but has a wide/unauditable clone footprint, treat the exposure as permanent regardless of history rewrite — rotation in step 3 is what matters. If the repo is private with a small, known set of clones, rewriting removes the secret from casual `git log`/`grep` discovery going forward.
6. If rewriting: coordinate with the team first (a rewrite changes every commit hash after the affected one). Use `git filter-repo --path <file> --invert-paths` (preferred) or the BFG Repo-Cleaner for large repos, then force-push and have every clone holder re-clone (not `git pull`) — a rebase or merge onto rewritten history reintroduces the old blobs.
7. Add the pattern to the scanner's ongoing config (pre-commit hook or CI gate) so the same class of secret is caught before commit next time, not just after the fact.

## Common Mistakes

- Rewriting git history and considering the incident closed without ever rotating the actual credential — the secret is still valid and usable by anyone who already has a clone or a cached blob.
- Treating a private repo as "not really exposed" — CI logs, forks, cached clones, and past collaborators with access all count as exposure.
- Force-pushing a history rewrite without warning the team first — everyone's local clone silently diverges and their next `git pull` either fails or resurrects the rewritten commits.
- Adding an allowlist entry for a match without confirming it's genuinely a non-sensitive fixture — a too-broad regex or path glob can blind the scanner to a real future leak.
- Scanning only `HEAD` (or only the current PR diff) instead of full history — a secret removed three commits ago is still sitting in the git object store.
