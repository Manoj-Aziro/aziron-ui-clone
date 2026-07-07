---
name: incident-root-cause-analysis
description: Use when a production incident is resolved and needs a formal root-cause writeup
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
---

# Incident Root Cause Analysis

## Overview

Turns a resolved production incident into a formal RCA: a reconstructed timeline, a 5-whys chain driven down to the systemic cause (not just the proximate trigger), contributing factors, and corrective actions with named owners and dates.

## When to Use

- A production incident has been mitigated/resolved and a postmortem or RCA document is due.
- Leadership or a customer needs a written explanation of what happened and what's changing to prevent recurrence.
- The team keeps seeing the "same kind" of incident and needs the systemic pattern named, not just the latest trigger.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to reconstruct the incident timeline from commit/deploy history)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block"
    }
  ]
}
```

## Workflow

1. Gather raw material before writing anything: the incident channel/timeline export, monitoring and alert timestamps, `git log --since=<window> --until=<window> --oneline` (and deploy logs) across the relevant repos to correlate deploys with the incident window, and the on-call engineer's own notes. Do not guess at timestamps — use the actual recorded ones.
2. Reconstruct a minute-by-minute timeline in one consistent timezone (UTC): first signal (alert or customer report), each escalation, each mitigation attempt, the fix or rollback, and confirmed recovery.
3. Run the 5 Whys from the proximate trigger down to the systemic cause: ask "why" at least five times, and stop only when the answer is a process or design gap that a corrective action can actually address. "The engineer made a mistake" is never the root cause — the next why is "why did the system allow that mistake to reach production/cause impact?"
4. List contributing factors separately from the root cause: things that worsened impact or slowed detection/recovery even though they didn't cause the incident (e.g. a missing alert threshold, an out-of-date runbook, no staging parity for the failing component).
5. Define corrective actions: each one gets a named owner (a person, not a team) and a target date. Separate actions that prevent recurrence from actions that only reduce time-to-detect or time-to-recover.
6. Fill in the RCA template below and circulate it for review before marking the incident closed.

```markdown
# Incident RCA: <title>

- **Severity:** SEV-<n>
- **Date/time (UTC):** <start> - <end>
- **Duration:** <hh:mm>
- **Author:** <name>
- **Status:** Draft | Reviewed | Final

## Summary
<2-3 sentences: what broke, who/what was affected, how it was resolved.>

## Impact
- Users/customers affected:
- Systems/services affected:
- Business impact (revenue, SLA, data):

## Timeline (UTC)
| Time | Event |
| --- | --- |
| HH:MM | First alert/report fired |
| HH:MM | Incident declared / on-call engaged |
| HH:MM | Mitigation attempt #1 |
| HH:MM | Root cause identified |
| HH:MM | Fix/rollback deployed |
| HH:MM | Confirmed recovery |

## Root Cause (5 Whys)
1. Why did <symptom> happen? <answer>
2. Why did <answer 1> happen? <answer>
3. Why did <answer 2> happen? <answer>
4. Why did <answer 3> happen? <answer>
5. Why did <answer 4> happen? <systemic root cause>

## Contributing Factors
- <factor 1 - e.g. missing alert threshold>
- <factor 2 - e.g. runbook out of date>

## Corrective Actions
| Action | Owner | Target Date | Type | Status |
| --- | --- | --- | --- | --- |
| <action> | <name> | <YYYY-MM-DD> | Prevents recurrence / Reduces MTTD / Reduces MTTR | Open |

## Lessons Learned
- <what worked>
- <what didn't>
```

## Common Mistakes

- Stopping the 5 Whys at "human error" or "the engineer forgot X" — that's a symptom of a missing safeguard, not the root cause.
- Writing corrective actions with no owner or date ("we should add monitoring") — these never get done; assign a name and a deadline.
- Conflating "when someone noticed" with the actual start of impact — makes detection time look better than it was; use the first real-impact timestamp.
- Skipping contributing factors because "the root cause explains everything" — factors that slowed detection/recovery are worth fixing even when they didn't cause the incident.
- Writing the RCA to assign blame ("X pushed a bad commit") instead of describing the systemic gap ("the deploy pipeline had no automated rollback on error-rate spike").
