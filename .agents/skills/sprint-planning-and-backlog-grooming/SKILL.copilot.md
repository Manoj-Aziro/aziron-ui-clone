---
name: sprint-planning-and-backlog-grooming
description: Use when preparing for sprint planning or grooming an upcoming backlog before committing the team to a sprint
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: copilot
---

# Sprint Planning & Backlog Grooming (GitHub Copilot)

## Overview

Grooms an upcoming backlog against a fixed bar (clear acceptance criteria, sized, no open blockers), checks the groomed set against the team's real capacity, and produces a single sprint goal — so the planning meeting is a commitment decision, not a discovery session.

## When to Use

- A sprint planning meeting is on the calendar and the backlog hasn't been groomed yet.
- Items are heading into planning with inconsistent sizing or missing acceptance criteria.
- The team's velocity trend hasn't been checked against capacity before committing to a sprint.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (for storing the grooming checklist and sprint-goal doc alongside the team's process docs)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

## Workflow

Use the editor to draft the grooming checklist and sprint-goal doc as a markdown file in the workspace; use the VS Code integrated terminal ("Run in Terminal") only for read-only lookups like checking a prior planning doc's git history — confirm any terminal command with the user before running it.

1. Ask the user to paste or export the current backlog candidates from Jira/Linear — Copilot has no direct board access, so work from what's provided in the workspace or chat.
2. Run a grooming pass on each item against a fixed bar: acceptance criteria are written and testable (not implementation steps), the item is sized, and it has no open blocker or unresolved cross-team dependency. Flag anything that fails the bar instead of guessing a fix.
3. Ask the user for the last 3 sprints of velocity and any known capacity subtractions (time off, on-call, interviews) for the upcoming sprint; compute the rolling average and net capacity.
4. Draft one sentence for the sprint goal, then select and order the groomed items so the committed set ladders up to it — call out anything groomed-but-cut so the user can confirm.
5. Save the finalized order, capacity math, and sprint goal as a single file in the workspace, and tell the user it's a draft to bring into the actual planning meeting — Copilot cannot run or attend that meeting.

## Common Mistakes

- Fabricating backlog items or velocity numbers instead of asking the user for the real export.
- Grooming happens live in the planning meeting instead of before it — the whole team burns time on discovery instead of making a commitment decision.
- Capacity is computed against ideal engineering-days instead of the rolling velocity average, so the team "commits" over 100% of what it has ever actually delivered.
- The sprint goal gets written after the backlog is already locked, so it becomes a label pasted on top instead of a filter used to choose what's in scope.
