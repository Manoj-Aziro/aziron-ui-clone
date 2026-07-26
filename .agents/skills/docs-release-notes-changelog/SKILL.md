---
name: "Release Notes & Changelog Author"
description: "Turns merged PRs, commits, and tickets into audience-tiered release notes and a Keep a Changelog entry, grouping changes and flagging breaking changes. Use at release cut time or when preparing a version's user-facing and developer-facing notes."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "release"
tags: ["release", "changelog", "git", "github"]
icon: "git-branch"
prerequisites:
  - id: "git-binary"
    label: "git available for history range queries"
    check:
      kind: "binary"
      value: "git"
      version: ">=2.20"
    severity: "block"
    install: "Install git from https://git-scm.com/downloads"
  - id: "gh-cli"
    label: "GitHub CLI for PR/issue metadata"
    check:
      kind: "binary"
      value: "gh"
    severity: "warn"
    install: "brew install gh  # then: gh auth login"
    docs: "https://cli.github.com/"
  - id: "gh-token"
    label: "GitHub token for API access"
    check:
      kind: "env"
      value: "GITHUB_TOKEN"
    targets: ["codex", "aziron"]
    severity: "warn"
    install: "export GITHUB_TOKEN=<a token with repo:read scope>"
---

# Release Notes & Changelog Author
Use this skill to convert the change set between two refs into clear, audience-tiered release notes and a `CHANGELOG.md` entry, so users and integrators know exactly what changed and what action they must take.

## Inputs
- A version range: previous tag/ref and the new tag/ref (defaults to last tag..HEAD).
- The new version number and release date.
- Optional: a Conventional Commits convention, labels for filtering, and the target audiences (end user, developer, ops).

## Safety
- Never publish or push tags/releases without explicit approval; this skill drafts notes only.
- Do not leak internal-only PRs, security-embargoed fixes, or customer names; mark anything ambiguous for human review.
- Attribute changes only to merged, landed work — never speculate about unmerged or reverted commits.

## Workflow
1. Resolve the range with `git log <prev>..<new> --no-merges` and enrich entries via `gh pr list --state merged` / `gh issue view` for titles, labels, and linked tickets.
2. Classify each change (Added / Changed / Fixed / Deprecated / Removed / Security) using labels or Conventional Commit prefixes; collapse noise (chore, ci, refactor) unless user-visible.
3. Detect breaking changes from `BREAKING CHANGE:` footers, major-version bumps, or `breaking` labels; write an explicit migration note for each.
4. Draft two tiers: a concise highlights section for end users (benefit-led, no jargon) and a detailed developer changelog (PR/issue links, technical specifics).
5. Produce a Keep-a-Changelog formatted entry under `[<version>] - <date>` and prepend it to `CHANGELOG.md`, preserving prior entries.
6. Cross-check version against the bump type (semver) and flag mismatches (e.g. breaking change under a minor bump).

## Summary
Reports the drafted release notes (both tiers), the changelog entry written, the list of breaking changes with migration notes, and any items quarantined for human review.
