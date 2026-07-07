---
name: sprint-planning-and-backlog-grooming
description: Use when preparing for sprint planning or grooming an upcoming backlog before committing the team to a sprint
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: aziron
---

# Sprint Planning & Backlog Grooming (Aziron)

## Overview

Grooms an upcoming backlog against a fixed bar (clear acceptance criteria, sized, no open blockers), checks the groomed set against the team's real capacity, and produces a single sprint goal — so the planning meeting is a commitment decision, not a discovery session. `aziron skill install sprint-planning-and-backlog-grooming` already ran the `binary:git` precheck below before this skill was deployed — this document is what to do next.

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

The `git` check blocks install — without it there's nowhere to durably store the grooming checklist and sprint-goal doc this skill produces. If this team's planning notes live in a dedicated tool instead (wiki, Jira description, planning app), the workflow below still applies; just point the output at that tool instead of a git-tracked file.

## Workflow

1. Pull the current backlog from the issue tracker (Jira board, Linear cycle, or export) and list every candidate item being considered for the next sprint.
2. Run a grooming pass on each item against a fixed bar: acceptance criteria are written and testable (not implementation steps), the item is sized (points or t-shirt size), and it has no open blocker or unresolved cross-team dependency.
3. Split or bounce anything that fails the bar back to the backlog owner rather than carrying it into planning unresolved — planning time is for deciding, not for writing acceptance criteria live.
4. Compute real capacity: take the rolling 3-sprint velocity average, then subtract planned time off, on-call load, interviews, and other known commitments for the upcoming sprint.
5. Draft one sentence that states the sprint goal. Select and order the groomed backlog so the committed items ladder up to that goal; cut anything groomed-but-unrelated even if there's room for it on paper.
6. Commit the finalized order, the capacity math, and the sprint goal as a single doc in the repo (or the team's process-docs location) and share it before the planning meeting starts.

## Common Mistakes

- Grooming happens live in the planning meeting instead of before it — the whole team burns time on discovery instead of making a commitment decision.
- Capacity is computed against ideal engineering-days instead of the rolling velocity average, so the team "commits" over 100% of what it has ever actually delivered.
- An item is accepted with acceptance criteria that describe how to build it instead of how to tell it's done.
- The sprint goal gets written after the backlog is already locked, so it becomes a label pasted on top instead of a filter used to choose what's in scope.
