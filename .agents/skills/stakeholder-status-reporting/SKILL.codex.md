---
name: stakeholder-status-reporting
description: Use when a recurring status update or executive summary is due for a project
category: product
kit: product-manager
role: Product Manager
provider: codex
---

# Stakeholder Status Reporting (Codex CLI)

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

Run `git log` (and any issue-tracker CLI) via Codex's sandboxed shell exec tool, and write the report with `apply_patch`. Everything here is local (no network), so it runs fine inside the default sandbox.

1. Read the previous status doc (or run `git log -1 --format=%cd` on it) to establish the reporting window, so this update neither overlaps nor gaps the last one.
2. Run `git log --oneline --since=<window-start>` for commits, plus pull closed issues/PRs from the tracker for the same window.
3. Translate raw commits/PRs into stakeholder-legible progress bullets grouped by workstream — drop internal-only changes.
4. Identify risks from what actually shows up in the commit/issue history. Tell the user which parts of the risk (severity, root cause, mitigation owner) are your inference versus confirmed fact, and ask them to correct anything you had to guess — organizational context isn't recoverable from git history alone.
5. Draft asks as one specific action with a deadline — confirm with the user that the ask is actually theirs to grant before including it.
6. Use `apply_patch` to write the one-page template below; trim ruthlessly to fit one page.
7. Have the user review it before it's sent, then keep the file under `docs/status/` (or the project's convention) so history stays diffable via `git log`.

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

- Asserting a risk's owner, root cause, or severity from commit history alone instead of flagging the inference to the user — git log shows what changed, not who's accountable or how worried leadership should be.
- Listing every commit instead of grouping into stakeholder-relevant themes.
- Burying a risk or ask inside a "progress" paragraph instead of its own labeled section.
- Sending the report without the user reviewing it first — a status update speaks for the team and shouldn't go out unreviewed.
- Letting the report grow past one page "just this once."
