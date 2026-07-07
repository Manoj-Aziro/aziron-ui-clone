---
name: release-notes-go-to-market
description: Use when a release is shipping and needs customer-facing notes and a GTM checklist
category: product
kit: product-manager
role: Product Manager
provider: claude
---

# Release Notes & Go-to-Market (Claude Code)

## Overview

Turns a range of merged engineering changes into customer-facing release notes and a go-to-market checklist, so a release doesn't ship without docs, support, and an announcement lined up.

## When to Use

- A release or version is about to ship and needs public-facing release notes, not just a raw changelog.
- Support or docs would otherwise be blindsided by a change because nobody translated the engineering diff into plain language.
- A launch needs a GTM checklist confirming docs/support/announcement are actually ready, not assumed to be.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (release notes are drafted from the merged-PR/commit history since the last tag)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

## Workflow

Use Bash for `git tag`/`git log`, Read to check a change's actual behavior when a commit message is ambiguous, and Write to produce the release notes.

1. Use Bash to find the last shipped tag (`git tag --sort=-creatordate | head -1`) and diff against it: `git log --oneline <last-tag>..HEAD`.
2. Filter to customer-relevant commits: drop internal-only changes; use Read on a commit's diff when the message alone doesn't tell you whether it's user-visible.
3. Translate each remaining commit/PR into one customer-facing sentence in the user's vocabulary, not the implementation's.
4. Group into categories (New, Improved, Fixed, Deprecated/Removed) ordered by customer impact. **Stop and ask the user** whether anything you're about to list is actually enabled for customers (behind a feature flag, still in a beta cohort, etc.) — the repo diff alone can't tell you rollout status, and listing a disabled feature as shipped is a real customer-trust problem.
5. Flag breaking/migration-required changes with their own callout and a pointer to migration steps.
6. Use Write to produce the release notes and run through the GTM checklist below; confirm docs/support/announcement status with the user rather than assuming they're done.
7. Commit the release notes (e.g. `docs/releases/<version>.md`) via Bash, tagged with the version.

Release notes + GTM checklist template:

```markdown
# Release Notes: <Version>

## New
- <Customer-facing sentence>

## Improved
- <Customer-facing sentence>

## Fixed
- <Customer-facing sentence>

## Breaking Changes / Deprecations
- <Change> — <migration steps or link>

## Go-to-Market Checklist
- [ ] Docs updated to reflect this release
- [ ] Support briefed on what changed and likely questions
- [ ] Announcement (blog/email/in-app) drafted and scheduled
- [ ] Breaking changes confirmed communicated ahead of the release, not just in the notes
- [ ] Feature flags for anything mentioned are actually enabled for the customers reading this
```

## Common Mistakes

- Listing a merged-but-flagged-off change as shipped without confirming rollout status with the user — a repo diff shows what merged, not what's actually live for customers.
- Copy-pasting commit messages as release notes instead of translating them into customer language.
- Shipping a breaking change without a distinct callout.
- Checking off the GTM checklist items yourself instead of confirming with the user that docs/support/announcement are genuinely ready.
- Writing the notes and publishing them without the user reviewing the customer-facing language first.
