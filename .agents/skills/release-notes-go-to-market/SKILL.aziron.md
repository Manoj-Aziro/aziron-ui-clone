---
name: release-notes-go-to-market
description: Use when a release is shipping and needs customer-facing notes and a GTM checklist
category: product
kit: product-manager
role: Product Manager
provider: aziron
---

# Release Notes & Go-to-Market (Aziron)

## Overview

Turns a range of merged engineering changes into customer-facing release notes and a go-to-market checklist, so a release doesn't ship without docs, support, and an announcement lined up. `aziron skill install release-notes-go-to-market` already verified the `git` prerequisite below before this skill was deployed.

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

This is a document skill, not a tool-driven one — `git` is the only dependency, since the merged commit range since the last release is the raw material the notes are built from.

## Workflow

Follow these steps directly in your editor and shell — there's no separate coding-agent tool involved once the skill is installed.

1. Identify the release range: find the last shipped tag (`git tag --sort=-creatordate | head -1`) and diff against it: `git log --oneline <last-tag>..HEAD`.
2. Filter to customer-relevant commits: drop internal-only changes (refactors, test-only commits, dependency bumps with no user-visible behavior change) and keep anything a user could notice.
3. Translate each remaining commit/PR into one customer-facing sentence, in the user's vocabulary, not the implementation's ("Exports now include custom fields," not "refactored CSV serializer").
4. Group into categories (New, Improved, Fixed, Deprecated/Removed) and order by customer impact, not merge order.
5. Flag anything breaking or requiring migration with its own callout and a pointer to migration steps — never let it blend into a routine "Improved" bullet.
6. Run the GTM checklist below before the release goes out and don't ship until every blocking item is checked.
7. Commit the release notes alongside the release (e.g. `docs/releases/<version>.md`), tagged with the version, so the note and the code it describes stay pinned together in git history.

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

- Copy-pasting commit messages as release notes — internal jargon and ticket IDs mean nothing to a customer.
- Shipping a breaking change without a distinct callout — it gets lost among routine "Improved" bullets.
- Treating the GTM checklist as a formality checked off after the release already shipped, instead of a gate before it ships.
- Forgetting to brief support before the release goes out — the first support hears of a change is from an angry ticket.
- Writing a release note for something that was merged but isn't actually reachable for customers yet (behind a disabled flag) — that isn't a release note until it's on.
