---
name: dependency-upgrade-management
description: Use when dependencies are outdated, flagged vulnerable, or a PR requires a version bump
category: developer
kit: developer
role: Developer
provider: codex
---

# Dependency Upgrade Management (Codex CLI)

## Overview

Upgrades outdated or vulnerable dependencies in controlled, bisectable batches — auditing what's actually outdated, checking changelogs for breaking changes, and re-running tests after each batch.

## When to Use

- `npm outdated`/`pip list --outdated`/`go list -u -m all` (or a Dependabot/Renovate PR) shows dependencies behind their latest version.
- A vulnerability scanner (`npm audit`, `pip-audit`, `govulncheck`, GitHub security alerts) flags a dependency.
- A PR specifically requires bumping one or more package versions.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "node-npm",
      "label": "Node.js/npm installed (example ecosystem check — swap for the project's actual package manager: pip, go mod, etc.)",
      "check": {"kind": "binary", "value": "npm"},
      "severity": "warn",
      "install": "https://nodejs.org/en/download",
      "docs": "https://docs.npmjs.com/cli/v10/commands/npm-outdated"
    }
  ]
}
```

`git` blocks. `node-npm` only warns and is illustrative — detect and use the project's actual package manager.

## Workflow

Run audit/upgrade/test commands through Codex's sandboxed shell exec tool. Registry lookups (`npm outdated`, `npm install <pkg>@<version>`) need network egress — if that's restricted in the sandbox, tell the user which command to run outside it rather than assuming the result.

1. Run `npm outdated` and `npm audit` (or the project's real equivalent) to see what's actually outdated/vulnerable.
2. Separate patch/minor bumps (batch together) from major bumps (review individually).
3. For every major bump, read its changelog before touching the lockfile; if network access to fetch it is blocked, say so rather than guessing at breaking changes.
4. Upgrade one logical group at a time (`npm install <pkg>@<version>`), never by hand-editing the manifest.
5. Run the full test suite and type/lint checks after each upgrade group — don't move to the next group until the current one is green.
6. For vulnerability-driven upgrades, re-run the audit afterward to confirm the advisory is actually resolved.
7. Commit each upgrade group separately with a Conventional Commit message, e.g. `chore(deps): bump express to 4.19.2 (CVE-2024-XXXXX)`.
8. If the repo has open Dependabot/Renovate PRs, mention them instead of duplicating the same bump manually.

## Common Mistakes

- Running one blanket update command across every dependency instead of committing upgrade groups separately.
- Treating a registry-lookup failure (blocked network) as "the package doesn't need updating" instead of flagging the sandbox limitation to the user.
- Skipping the test run after a batch and moving straight to the next one.
- Running an automatic "fix vulnerabilities --force"-style command without reviewing what it actually changed.
- Duplicating a manual bump that a Dependabot/Renovate PR already covers.
