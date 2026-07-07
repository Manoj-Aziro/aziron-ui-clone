---
name: one-on-one-and-feedback
description: Use when preparing for a 1:1 or giving structured feedback to a report
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: copilot
---

# 1:1 & Structured Feedback (GitHub Copilot)

## Overview

Builds a 1:1 agenda that puts the report's topics first, frames any feedback with the Situation-Behavior-Impact (SBI) model instead of vague traits, and tracks whether last time's action items actually got followed up on.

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

## Workflow

Open the prior notes file in the editor and use the VS Code integrated terminal ("Run in Terminal") only to check its git history if needed; draft the new agenda and any SBI-framed feedback points as a markdown file in the workspace for the user to review before the meeting.

1. Open the previous 1:1 notes file (ask the user where it lives if it's not obvious) and check whether the agreed action items are marked done — flag any that are still open instead of silently dropping them.
2. Draft an agenda skeleton with an empty "their topics" section first, and ask the user to either fill it in themselves or share what the report has raised recently — do not invent topics on the report's behalf.
3. Add the user's own topics after that, prioritizing anything time-sensitive over routine status updates.
4. For any feedback point the user wants to raise, draft it in SBI form (Situation, Behavior, Impact) using concrete, observable language — flag any input that's still trait-based ("not a team player") and ask the user for the specific incident behind it before finalizing the wording.
5. Save the finished agenda/feedback draft to a file in the workspace, and remind the user explicitly: **delivering this feedback and running the actual conversation is the user's job** — Copilot can prepare the material but cannot sit in the 1:1.
6. After the meeting, if the user reports back what was agreed, update the notes file with the new action items and owners so the next 1:1 starts from an accurate state.

## Common Mistakes

- Drafting feedback as if it were already confirmed fact instead of the user's account of an incident — always frame it as their observation, ready for them to adjust.
- Filling the "their topics" section with guesses instead of leaving it for the report's actual input.
- Treating the drafted agenda as if the conversation happened — it hasn't; the user still has to have it.
- Losing track of open action items across sessions because the notes file was never actually updated after a meeting.
