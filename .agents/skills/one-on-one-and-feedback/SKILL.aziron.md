---
name: one-on-one-and-feedback
description: Use when preparing for a 1:1 or giving structured feedback to a report
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: aziron
---

# 1:1 & Structured Feedback (Aziron)

## Overview

Builds a 1:1 agenda that puts the report's topics first, frames any feedback with the Situation-Behavior-Impact (SBI) model instead of vague traits, and tracks whether last time's action items actually got followed up on. `aziron skill install one-on-one-and-feedback` already ran the `binary:git` precheck below before this skill was deployed — this document is what to do next.

## When to Use

- A recurring 1:1 is coming up and there's no agenda yet, or last time's action items were never checked.
- Feedback needs to land on a specific behavior or incident and is at risk of coming out vague ("be more proactive") or personal instead of concrete.
- A report raised something async that deserves a structured conversation rather than an in-the-moment reaction.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (for storing 1:1 notes alongside the team's process docs, if that's the team's practice)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

The `git` check blocks install, since this skill defaults to storing 1:1 notes in a version-controlled file. If this team keeps notes in a dedicated tool instead (Lattice, 15Five, a private doc), the workflow still applies — just point the output at that tool instead of a git-tracked file.

## Workflow

1. Before the 1:1, pull up last time's notes and check whether the agreed action items actually got done — don't let them silently disappear.
2. Send the report a lightweight prompt to add their own topics first (message, shared doc, or agenda template) — their agenda goes first, always, even if you have something you consider more urgent.
3. Add your own topics after theirs, prioritizing anything time-sensitive (a performance concern, an upcoming org change) over status updates that could have been async.
4. For any feedback item, frame it with SBI: Situation (the specific moment), Behavior (an observable action, not a trait or label), Impact (the concrete effect on the person, team, or outcome) — then stop and let them respond before jumping to next steps.
5. Close by restating the agreed action items with an owner and a check-in point, and write them down somewhere both people can find again.
6. Commit the notes to the team's private notes repo (or whatever storage the team actually uses) so the next 1:1 starts with the follow-up check in step 1.

## Common Mistakes

- Filling the whole 1:1 with status updates that could have been a Slack message, leaving no room for what the report actually wanted to talk about.
- Framing feedback around a trait or label ("you're not a team player") instead of a specific situation and an observable behavior — invites defensiveness instead of change.
- Skipping the follow-up check on last time's action items, so they quietly die and the report notices no one is tracking them.
- Saving up negative feedback for a big periodic batch instead of giving it close to the specific situation while it's still actionable.
