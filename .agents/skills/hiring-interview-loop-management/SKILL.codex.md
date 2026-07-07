---
name: hiring-interview-loop-management
description: Use when running an interview loop that needs consistent scorecards across interviewers
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: codex
---

# Hiring Interview Loop Management (Codex CLI)

## Overview

Defines the signal areas an interview loop needs to cover, gives each interviewer a calibrated scorecard rubric scoped to the round they own, and structures the debrief so the discussion compares independent evidence instead of anchoring on whoever speaks first.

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

## Workflow

Draft the signal-area map and per-round scorecard templates as files via `apply_patch`; use Codex's sandboxed shell exec tool only for read-only lookups (e.g. finding a past loop's templates via `git log`). Codex's sandbox has no network access to the ATS/recruiting platform, so actual scorecard submission and the debrief conversation happen outside it.

1. Ask the user (or read from a role's existing job description/rubric doc) what the loop needs to signal on, then draft 3-5 signal areas with exactly one owning round per area — flag it to the user if two rounds look like they'd test the same thing or if an area has no owning round.
2. For each round, draft a scorecard template scoped to its owning signal area(s): a calibrated 1-4 rubric with concrete descriptions per level, plus a required evidence field — write these as separate files so each interviewer gets only their round's template.
3. Remind the user that scorecards must be submitted independently (through the ATS, not shared informally) before the debrief — this can't be enforced from the sandbox, only flagged as a process requirement in the templates.
4. If the user shares completed scorecards after interviews, help order them for the debrief (fixed order, lowest score first) rather than by seniority, and summarize the evidence fields per signal area — but the actual debrief discussion and hire/no-hire call happen with the human panel, not in this tool.
5. Once the user reports the outcome, write it to a loop-history file via `apply_patch` alongside the scorecards, so the next loop's calibration has real examples to start from.

## Common Mistakes

- Drafting a single generic scorecard for the whole loop instead of one template per round scoped to that round's signal area.
- Summarizing scorecards in an order that puts the most senior interviewer's evidence first — always order lowest-to-highest score instead.
- Treating a rubric number without a filled-in evidence field as usable signal — ask the user to get the evidence filled in before summarizing it as a data point.
- Assuming this tool can pull candidate data or scores from the ATS directly — it can't; work from what the user provides.
