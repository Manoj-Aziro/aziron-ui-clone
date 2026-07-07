---
name: stakeholder-status-reporting
description: Use when a recurring status update or executive summary is due for a project
category: product
kit: product-manager
role: Product Manager
provider: aziron
---

# Stakeholder Status Reporting (Aziron)

## Overview

Produces a one-page stakeholder status update by pulling recent progress (commits, closed issues/PRs) into a structured progress/risks/asks report, on a repeatable cadence. `aziron skill install stakeholder-status-reporting` already verified the `git` prerequisite below before this skill was deployed.

## When to Use

- A weekly, biweekly, or monthly status update or executive summary is due and needs to be written.
- Stakeholders keep asking "what shipped since last time" and nothing currently pulls that together in one place.
- A project needs to escalate a risk or an ask, and burying it in a long narrative update would get it missed.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (recent commits/PRs are the primary source material for the report)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

This is a document skill, not a tool-driven one — `git` is the only dependency, since recent commit history is the primary raw material the report is built from.

## Workflow

Follow these steps directly in your editor and shell — there's no separate coding-agent tool involved once the skill is installed.

1. Establish the reporting window: find the date of the last status update (the previous report's own date, or `git log -1 --format=%cd` on the last status doc) so this update neither overlaps nor gaps the previous one.
2. Pull raw source material: `git log --oneline --since=<window-start>` (scoped to the relevant branch/path) for commits, plus closed issues/PRs from the tracker for the same window.
3. Translate raw commits/PRs into stakeholder-legible progress bullets, grouped by workstream or theme — not one bullet per commit — and drop internal-only changes (refactors, dependency bumps) that don't change what a stakeholder can observe.
4. Identify risks: anything off-track, blocked, or newly discovered since the last report. State impact and a mitigation or next step, not just the problem.
5. Draft asks: anything you need from the reader — a decision, budget, an unblock — stated as one specific action with a deadline, never buried in prose.
6. Assemble into the one-page template below and trim ruthlessly to fit one page or one scroll; cut detail before cutting a section.
7. Send or post on the agreed cadence, and keep prior reports in the repo (e.g. `docs/status/`) so progress over time stays diffable via `git log`.

One-page status report template:

```markdown
# Status: <Project> — <Date>

## Progress
- <Theme 1>: <what shipped/changed, stakeholder-legible>
- <Theme 2>: <what shipped/changed, stakeholder-legible>

## Risks
- <Risk>: <impact> — <mitigation/next step>, owner: <name>

## Asks
- <Specific action needed from the reader> — needed by <date>

## Next
- <What's planned before the next update>
```

## Common Mistakes

- Listing every commit instead of grouping into stakeholder-relevant themes — turns a status report into a changelog nobody reads.
- Burying a risk or ask inside a "progress" paragraph instead of giving it its own labeled section — it gets missed.
- Reporting a risk with no mitigation or owner attached — reads as an alarm with no plan.
- Skipping a cadence because there's "nothing to report" — silence reads as a red flag to stakeholders; a short "on track, no change" update is still expected.
- Letting the report grow past one page "just this once" — it erodes the format's entire value, which is being fast to read.
