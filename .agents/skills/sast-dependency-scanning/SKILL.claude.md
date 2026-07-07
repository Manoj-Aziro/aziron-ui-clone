---
name: sast-dependency-scanning
description: Use when code needs static analysis or dependency vulnerability scanning before merge
category: security
kit: security-engineer
role: Security Engineer
provider: claude
---

# SAST & Dependency Scanning (Claude Code)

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

Use the Bash tool for every scan below; use Read to inspect flagged files during triage. Never auto-suppress or auto-fix a high/critical finding without showing the user the exact line and getting their sign-off first.

1. Scope the diff: `git diff --name-only origin/main...HEAD` (substitute the actual base branch).
2. Run static analysis: `semgrep --config auto --error --json --output semgrep-results.json .` (swap `--config` for the org's curated ruleset if one exists).
3. Run dependency scanning for the ecosystem in play: `npm audit --audit-level=high --json > npm-audit.json`, `pip-audit -r requirements.txt -f json -o pip-audit.json`, or the project's equivalent.
4. Read each finding's file/line and triage it against the actual diff: true positive/high-critical, true positive/low-medium, or false positive. Present the triage table to the user before acting — severity judgment calls (e.g. "is this sanitizer sufficient") shouldn't be made unilaterally.
5. For confirmed high/critical true positives, propose the fix and apply it only after the user agrees; for false positives, add an explicit suppression comment linking the justification — never a bare `// nosemgrep`.
6. Re-run both scans after fixes land and report the before/after finding counts; only tell the user the merge is unblocked once both scans confirm it.

## Common Mistakes

- Auto-fixing or auto-suppressing a flagged finding without walking the user through why it's a true or false positive first.
- Running `semgrep --config auto` against the whole repo instead of scoping review to the diff — pre-existing findings swamp the ones that matter.
- Suppressing a finding with no comment explaining why — six months later nobody knows if it's still valid.
- Missing that the actual CVE lives in a transitive dependency — `npm audit`/`pip-audit` already walk the full tree.
- Reporting "scan passed" from the first run without re-running after fix commits actually land.
