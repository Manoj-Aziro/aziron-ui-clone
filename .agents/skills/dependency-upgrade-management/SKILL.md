---
name: dependency-upgrade-management
description: Use when dependencies are outdated, flagged vulnerable, or a PR requires a version bump
category: developer
kit: developer
role: Developer
---

# Dependency Upgrade Management

## Overview

Upgrades outdated or vulnerable dependencies in controlled, bisectable batches — auditing what's actually outdated, checking changelogs for breaking changes, and re-running tests after each batch — instead of bumping everything in one uncontrolled commit.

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

`git` blocks — each upgrade batch needs its own bisectable commit. The package-manager check only warns and is illustrative: swap `npm` for `pip`, `go mod`, or whatever this repo's ecosystem actually uses.

## Workflow

1. Identify what's actually outdated/vulnerable: `npm outdated` and `npm audit` (or `pip list --outdated` + `pip-audit`, or `go list -u -m all` + `govulncheck` — match the project's real package manager).
2. Separate patch/minor bumps (usually safe to batch together) from major bumps (each needs individual review).
3. For every major-version bump, read its changelog/release notes before touching the lockfile — look specifically for removed APIs, changed defaults, and Node/language version floor changes.
4. Upgrade one logical group at a time — e.g. all patch/minor together, then each major separately — rather than bumping everything in a single commit, so `git bisect` stays useful if something breaks later.
5. Regenerate the lockfile deterministically through the package manager: `npm install <pkg>@<version>` (updates `package.json` and `package-lock.json` together) rather than hand-editing the manifest.
6. Run the full test suite and any type/lint checks after each upgrade group: `npm test && npm run typecheck`.
7. For vulnerability-driven upgrades, re-run the audit afterward to confirm the advisory is actually resolved: `npm audit --audit-level=high`.
8. Commit each upgrade group separately with a Conventional Commit message, e.g. `chore(deps): bump express to 4.19.2 (CVE-2024-XXXXX)`.
9. If the repo uses Dependabot/Renovate, prefer reviewing and merging its PRs over manual bumps — merge passing patch/minor PRs promptly so majors don't pile up into one large, risky batch later.

## Common Mistakes

- Running a blanket `npm update` (or equivalent) across every dependency in one commit — if something breaks afterward, there's no way to bisect which bump caused it.
- Bumping a major version without reading its changelog — a silent breaking change surfaces as a runtime error instead of being caught during the upgrade.
- Trusting `npm audit fix --force` to silently resolve every vulnerability — it can jump multiple majors and break the app; review what it actually changed before accepting.
- Leaving Dependabot/Renovate PRs unreviewed for weeks — the backlog compounds into one large, riskier batch upgrade later.
- Only checking direct dependencies and skipping transitive ones after a bump — vulnerable code often lives several levels down in the dependency tree.
