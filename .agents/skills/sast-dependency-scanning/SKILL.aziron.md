---
name: sast-dependency-scanning
description: Use when code needs static analysis or dependency vulnerability scanning before merge
category: security
kit: security-engineer
role: Security Engineer
provider: aziron
---

# SAST & Dependency Scanning (Aziron)

## Overview

Runs static application security testing (semgrep) and dependency vulnerability scanning (`npm audit`, `pip-audit`, or equivalent) against a change, triages findings into true positives versus noise, and blocks the merge only on confirmed high/critical-severity issues. `aziron skill install sast-dependency-scanning` already ran the `git`/`semgrep` prechecks below before this skill was deployed.

## When to Use

- A PR is about to merge and hasn't had a static analysis or dependency vulnerability pass yet.
- A new third-party dependency was added or bumped and its transitive tree needs checking for known CVEs.
- CI's SAST/dependency gate flagged findings and someone needs to triage which are real before the merge can proceed.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to scope the scan to the changed files and gate the merge)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "semgrep",
      "label": "semgrep installed for static analysis",
      "check": {"kind": "binary", "value": "semgrep"},
      "severity": "warn",
      "install": "https://semgrep.dev/docs/getting-started/",
      "docs": "https://semgrep.dev/docs/",
      "setup": [
        {"id": "install-semgrep", "label": "Install semgrep via pip", "kind": "command", "argv": ["pip", "install", "semgrep"]}
      ]
    }
  ]
}
```

The `semgrep` prerequisite only warned at install — if it failed, `aziron skill install` offered the `pip install semgrep` setup step; re-run it now if you skipped it, or swap in your org's SAST tool of choice.

## Workflow

1. Scope the diff: `git diff --name-only origin/main...HEAD` (substitute the actual base branch) — don't run a full-repo scan and drown the PR in pre-existing findings.
2. Run static analysis: `semgrep --config auto --error --json --output semgrep-results.json .` (or `--config` pointed at your org's curated ruleset instead of `auto`).
3. Run dependency scanning for the ecosystem in play: `npm audit --audit-level=high --json > npm-audit.json` for Node, `pip-audit -r requirements.txt -f json -o pip-audit.json` for Python, or your org's equivalent.
4. Triage every finding against the actual changed files — true positive/high-critical blocks merge, true positive/low-medium becomes a follow-up ticket, false positive gets an explicit documented suppression.
5. Only block the merge on confirmed true positives at high/critical severity.
6. Re-run both scans after fixes land to confirm blocking findings are actually resolved. For CI runners installing this skill non-interactively, wire both commands into the pipeline as a required check rather than relying on someone remembering to run them locally.

## Common Mistakes

- Treating every semgrep/npm-audit hit as a merge blocker — only high/critical true positives should block.
- Running `semgrep --config auto` against the whole repo instead of scoping review to the diff.
- Suppressing a finding with no comment explaining why — six months later nobody knows if it's still valid.
- Missing that the actual CVE lives in a transitive dependency — `npm audit`/`pip-audit` already walk the full tree; don't manually restrict them to top-level packages.
- Scanning once at PR open and never re-scanning after the fix commit, so the "resolved" finding is never actually verified closed.
