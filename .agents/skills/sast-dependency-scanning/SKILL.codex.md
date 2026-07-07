---
name: sast-dependency-scanning
description: Use when code needs static analysis or dependency vulnerability scanning before merge
category: security
kit: security-engineer
role: Security Engineer
provider: codex
---

# SAST & Dependency Scanning (Codex CLI)

## Overview

Runs static application security testing (semgrep) and dependency vulnerability scanning (`npm audit`, `pip-audit`, or equivalent) against a change, triages findings into true positives versus noise, and blocks the merge only on confirmed high/critical-severity issues.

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

## Workflow

Run every scan through Codex's sandboxed shell exec tool; use `apply_patch` only for user-approved fixes or suppression comments, never to silently rewrite a flagged line.

1. Scope the diff: `git diff --name-only origin/main...HEAD` (substitute the actual base branch).
2. Run static analysis: `semgrep --config auto --error --json --output semgrep-results.json .` (swap `--config` for the org's curated ruleset if one exists).
3. Run dependency scanning for the ecosystem in play: `npm audit --audit-level=high --json > npm-audit.json`, `pip-audit -r requirements.txt -f json -o pip-audit.json`, or the project's equivalent.
4. Inspect each flagged file/line via exec and triage against the actual diff: true positive/high-critical, true positive/low-medium, or false positive. Report the triage table to the user before acting.
5. For confirmed high/critical true positives, propose the fix via `apply_patch` only after the user agrees; for false positives, add an explicit suppression comment with the justification.
6. Re-run both scans after fixes land and report the before/after finding counts before telling the user the merge is unblocked.

## Common Mistakes

- Applying a patch to fix or suppress a flagged finding without surfacing the reasoning to the user first.
- Running `semgrep --config auto` against the whole repo instead of scoping review to the diff.
- Suppressing a finding with no comment explaining why.
- Missing that the actual CVE lives in a transitive dependency — `npm audit`/`pip-audit` already walk the full tree.
- Reporting "scan passed" from the first exec run without re-running after fix commits actually land.
