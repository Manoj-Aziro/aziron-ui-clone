---
name: sprint-planning-and-backlog-grooming
description: Use when preparing for sprint planning or grooming an upcoming backlog before committing the team to a sprint
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: claude
---

# Sprint Planning & Backlog Grooming (Claude Code)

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

Use the Bash tool to check for a prior grooming/velocity doc in the repo and to inspect any exported tracker data; use Write to draft the grooming checklist, capacity math, and sprint-goal doc as a single markdown file; use Read to review it before handing it off.

1. Ask the user for (or read from an already-exported file) the current backlog candidates — Claude Code has no direct Jira/Linear API access, so don't assume you can pull the board yourself; work from what the user pastes or exports.
2. Run a grooming pass on each item against a fixed bar: acceptance criteria are written and testable (not implementation steps), the item is sized, and it has no open blocker or unresolved cross-team dependency. Flag anything that fails the bar rather than guessing a fix for it.
3. Ask the user for the team's last 3 sprints of velocity (or read it from a stored doc via Bash/Read) and any known capacity subtractions (time off, on-call, interviews) for the upcoming sprint; compute the rolling average and net capacity.
4. Draft one sentence for the sprint goal, then select and order the groomed items so the committed set ladders up to it — surface anything groomed-but-cut so the user can sanity-check the call.
5. Write the finalized order, capacity math, and sprint goal to a single file with Write (e.g. `sprint-planning/<sprint-id>.md`), and tell the user this is a draft for them to walk into the actual planning meeting with — Claude Code cannot run or attend that meeting.

## Common Mistakes

- Fabricating backlog items or velocity numbers instead of asking the user for the actual export — there is no live tracker connection to fall back on.
- Grooming happens live in the planning meeting instead of before it — the whole team burns time on discovery instead of making a commitment decision.
- Capacity is computed against ideal engineering-days instead of the rolling velocity average, so the team "commits" over 100% of what it has ever actually delivered.
- The sprint goal gets written after the backlog is already locked, so it becomes a label pasted on top instead of a filter used to choose what's in scope.
