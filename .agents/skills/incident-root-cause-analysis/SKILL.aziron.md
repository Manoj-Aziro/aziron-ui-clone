---
name: incident-root-cause-analysis
description: Use when a production incident is resolved and needs a formal root-cause writeup
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: aziron
---

# Incident Root Cause Analysis (Aziron)

## Overview

Turns a resolved production incident into a formal RCA: a reconstructed timeline, a 5-whys chain driven down to the systemic cause (not just the proximate trigger), contributing factors, and corrective actions with named owners and dates. `aziron skill install incident-root-cause-analysis` already ran the `binary:git` precheck below before this skill was deployed.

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

1. Gather raw material before writing anything: the incident channel/timeline export, monitoring and alert timestamps, `git log --since=<window> --until=<window> --oneline` (and deploy logs) across the relevant repos, and the on-call engineer's own notes. Use the actual recorded timestamps, never an estimate.
2. Reconstruct a minute-by-minute timeline in one consistent timezone (UTC): first signal, each escalation, each mitigation attempt, the fix/rollback, and confirmed recovery.
3. Run the 5 Whys from the proximate trigger down to the systemic cause: ask "why" at least five times and stop only at a process/design gap a corrective action can address — "human error" is never the final answer; the next why is what let that error matter.
4. List contributing factors separately from the root cause — things that worsened impact or slowed detection/recovery without being the cause.
5. Define corrective actions with a named owner (a person) and a target date each, separating "prevents recurrence" from "reduces detection/recovery time."
6. Fill in the RCA template below and circulate it for review before closing the incident.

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

- Stopping the 5 Whys at "human error" instead of asking why the system allowed that error to matter.
- Writing corrective actions with no owner or date — these never get done.
- Conflating "when someone noticed" with the actual start of impact.
- Skipping contributing factors because "the root cause explains everything."
- Writing the RCA to assign blame instead of describing the systemic gap.
