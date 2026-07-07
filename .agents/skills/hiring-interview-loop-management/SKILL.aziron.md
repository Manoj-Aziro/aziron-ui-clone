---
name: hiring-interview-loop-management
description: Use when running an interview loop that needs consistent scorecards across interviewers
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: aziron
---

# Hiring Interview Loop Management (Aziron)

## Overview

Defines the signal areas an interview loop needs to cover, gives each interviewer a calibrated scorecard rubric scoped to the round they own, and structures the debrief so the discussion compares independent evidence instead of anchoring on whoever speaks first. `aziron skill install hiring-interview-loop-management` already ran the `binary:git` precheck below before this skill was deployed — this document is what to do next.

## When to Use

- A new interview loop is being assembled and interviewers don't yet share a rubric for what "strong hire" looks like per round.
- Debriefs tend to converge quickly on one interviewer's opinion instead of comparing independent scorecards.
- Past hire/no-hire calls show inconsistent bars between interviewers for the same signal area.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (for storing scorecard templates and rubrics alongside the team's process docs)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

The `git` check blocks install, since this skill's output — the loop's signal-area map and rubric templates — is meant to be versioned and reused across loops. Scorecard submission itself still happens in whatever ATS/recruiting platform the org already uses.

## Workflow

1. Before scheduling the loop, define 3-5 signal areas the loop needs to cover in total (e.g. system design, coding, collaboration, domain depth) and assign exactly one owning round to each — two rounds silently testing the same thing while another signal area goes uncovered is a common failure mode.
2. Give every interviewer a scorecard template scoped to the signal area(s) their round owns: a calibrated rubric describing what a 1/2/3/4 rating concretely looks like (not just a number), plus a required "evidence" field for specific examples from the interview.
3. Have interviewers submit scorecards independently before the debrief — no reading each other's scores or discussing the candidate informally beforehand.
4. In the debrief, read scorecards in a fixed order unrelated to seniority or how vocal someone is (e.g. alphabetically by round), and have the lowest score speak before the highest so the room doesn't anchor on the first strong opinion.
5. Make the call against the signal areas defined in step 1, not against a generic overall impression — a strong feeling with no evidence attached in the scorecard is not signal.
6. Commit the rubric templates and signal-area map to the repo, and record the debrief outcome (hire/no-hire plus reasoning) so the next loop's calibration session has real examples to reference.

## Common Mistakes

- Letting the most senior or most vocal interviewer share their read first — everyone else's score in the room quietly drifts toward it.
- Reusing one generic scorecard across every round instead of scoping each to its round's specific signal area — produces five overlapping "general impression" scores and leaves some skills uncovered.
- Interviewers discussing the candidate before scorecards are submitted, contaminating independence.
- Treating a rubric number without the required evidence field as sufficient grounds for a hire/no-hire call.
