---
name: sast-dependency-scanning
description: Use when code needs static analysis or dependency vulnerability scanning before merge
category: security
kit: security-engineer
role: Security Engineer
---

# SAST & Dependency Scanning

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

The `semgrep` check only warns — some teams standardize on an alternative SAST tool (CodeQL, Snyk Code) instead, and the workflow below still applies with the tool swapped.

## Workflow

1. Scope the diff: `git diff --name-only origin/main...HEAD` (substitute the actual base branch) to know which files actually changed — don't run a full-repo scan and drown the PR in pre-existing findings.
2. Run static analysis: `semgrep --config auto --error --json --output semgrep-results.json .` (or `--config` pointed at your org's curated ruleset instead of `auto` once one exists).
3. Run dependency scanning for the ecosystem in play: `npm audit --audit-level=high --json > npm-audit.json` for Node, `pip-audit -r requirements.txt -f json -o pip-audit.json` for Python, or your org's equivalent (Snyk, `govulncheck`, `cargo audit`).
4. Triage every finding against the actual changed files:
   - **True positive, high/critical severity** — this blocks merge. Fix it or get an explicit, time-boxed exception from a security engineer.
   - **True positive, low/medium severity** — file a follow-up ticket; don't block merge on it by default.
   - **False positive / accepted pattern** (e.g. a semgrep rule flagging a sanitized template string, or a dependency CVE that doesn't apply to how the library is used) — suppress it explicitly with a comment linking the justification, not silently.
5. Only block the merge on confirmed true positives at high/critical severity. Everything else is a follow-up, not a gate.
6. Re-run the same two scans after fixes land to confirm the blocking findings are actually resolved before approving.

## Common Mistakes

- Treating every semgrep/npm-audit hit as a merge blocker — alert fatigue trains people to bypass the gate entirely; only high/critical true positives should block.
- Running `semgrep --config auto` against the whole repo instead of scoping review to the diff — pre-existing findings the PR didn't introduce swamp the ones that matter.
- Suppressing a finding with `// nosemgrep` or an audit ignore and no comment explaining why — six months later nobody knows if it's still valid.
- Only scanning direct dependencies and missing that the actual CVE is in a transitive dependency three levels down — `npm audit`/`pip-audit` already walk the full tree, don't manually restrict them to top-level packages.
- Scanning once at PR open and never re-scanning after the fix commit, so the "resolved" finding is never actually verified closed.
