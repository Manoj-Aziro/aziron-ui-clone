---
name: dependency-upgrade-management
description: Use when dependencies are outdated, flagged vulnerable, or a PR requires a version bump
category: developer
kit: developer
role: Developer
provider: aziron
---

# Dependency Upgrade Management (Aziron)

## Overview

Upgrades outdated or vulnerable dependencies in controlled, bisectable batches — auditing what's actually outdated, checking changelogs for breaking changes, and re-running tests after each batch. `aziron skill install dependency-upgrade-management` already ran the `git`/`node-npm` prechecks below before this skill was deployed.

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

`git` blocks install entirely. `node-npm` only warns and is illustrative — swap it for the ecosystem this repo actually uses.

## Workflow

1. If the `node-npm` (or project-equivalent) prerequisite warned during install, confirm the real package manager for this repo works before continuing (`pip --version`, `go version`, etc.).
2. Identify what's actually outdated/vulnerable: `npm outdated` and `npm audit` (or the project's equivalent).
3. Separate patch/minor bumps (safe to batch) from major bumps (review individually).
4. For every major bump, read its changelog/release notes before touching the lockfile.
5. Upgrade one logical group at a time rather than everything in a single commit, so `git bisect` stays useful.
6. Regenerate the lockfile deterministically through the package manager rather than hand-editing the manifest.
7. Run the full test suite and type/lint checks after each upgrade group.
8. For vulnerability-driven upgrades, re-run the audit afterward to confirm the advisory is actually resolved.
9. Commit each upgrade group separately with a Conventional Commit message, e.g. `chore(deps): bump express to 4.19.2 (CVE-2024-XXXXX)`.
10. Prefer reviewing/merging Dependabot/Renovate PRs over manual bumps where the tooling is already configured.

## Common Mistakes

- Treating the `warn`-severity ecosystem check as "handled" just because install completed — confirm the actual package manager for this repo before running any upgrade command.
- Running a blanket update across every dependency in one commit — makes it impossible to bisect which bump broke something.
- Bumping a major version without reading its changelog first.
- Trusting an automatic "fix vulnerabilities" command to silently resolve everything without reviewing what it changed.
- Leaving dependency-bot PRs unreviewed for weeks, letting the backlog compound into a risky batch later.
