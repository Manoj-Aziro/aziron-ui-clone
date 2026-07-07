---
name: stakeholder-status-reporting
description: Use when a recurring status update or executive summary is due for a project
category: product
kit: product-manager
role: Product Manager
provider: claude
---

# Stakeholder Status Reporting (Claude Code)

## Overview

Produces a one-page stakeholder status update by pulling recent progress (commits, closed issues/PRs) into a structured progress/risks/asks report, on a repeatable cadence.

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

## Workflow

Use Bash for `git log` and any issue-tracker CLI, Read to check the previous status doc, and Write to produce the new one.

1. Use Read on the previous status doc (or Bash `git log -1 --format=%cd` on it) to establish the reporting window, so this update neither overlaps nor gaps the last one.
2. Use Bash to pull raw source material: `git log --oneline --since=<window-start>` for commits, plus closed issues/PRs from the tracker for the same window.
3. Translate raw commits/PRs into stakeholder-legible progress bullets grouped by workstream — drop internal-only changes.
4. Identify risks from what actually shows up in the commit/issue history. **Stop and ask the user** before asserting a risk's severity, root cause, or mitigation owner that isn't evident from the repo — organizational context (who owns what, what leadership already knows) isn't something you can infer from git history.
5. Draft asks as one specific action with a deadline — confirm with the user that the ask is actually theirs to grant before including it.
6. Use Write to assemble the one-page template below; trim ruthlessly to fit one page.
7. Report back to the user for review before it's sent, then keep the file under `docs/status/` (or the project's convention) so history stays diffable via `git log`.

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

- Asserting a risk's owner, root cause, or severity from commit history alone instead of confirming with the user — git log shows what changed, not who's accountable or how worried leadership should be.
- Listing every commit instead of grouping into stakeholder-relevant themes.
- Burying a risk or ask inside a "progress" paragraph instead of its own labeled section.
- Sending the report without the user reviewing it first — a status update speaks for the team and shouldn't go out unreviewed.
- Letting the report grow past one page "just this once."
