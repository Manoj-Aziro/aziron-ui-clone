---
name: incident-root-cause-analysis
description: Use when a production incident is resolved and needs a formal root-cause writeup
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: claude
---

# Incident Root Cause Analysis (Claude Code)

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

Use the Bash tool for `git log`/deploy-history correlation and Read for any incident export, monitoring dump, or on-call notes the user provides as files; use Write to produce the final RCA document. Never invent timestamps, impact numbers, or quotes that weren't in the material you were given or told directly by the user — ask for the missing specifics instead of filling gaps with plausible-sounding placeholders.

1. Gather raw material: run `git log --since=<window> --until=<window> --oneline` (and check deploy logs if available) to correlate deploys with the incident window; Read any incident-channel export, monitoring/alert dump, or on-call notes the user has shared. If the user hasn't provided a timeline export, ask for the key timestamps (first alert, declared, mitigated, resolved) rather than guessing.
2. Reconstruct a minute-by-minute timeline in one consistent timezone (UTC).
3. Run the 5 Whys from the proximate trigger down to the systemic cause, stopping only at a process/design gap a corrective action can address — flag it to the user if an answer looks like it's landing on "human error" and push one more why.
4. List contributing factors separately from the root cause.
5. Draft corrective actions and explicitly ask the user to confirm or supply the owner and target date for each — don't invent names or dates.
6. Fill in the RCA template below with Write, save it to wherever the repo's incident docs live (ask if unclear), and read it back to the user for review before treating it as final.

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

- Filling in timestamps, impact figures, or owner names with plausible-sounding placeholders instead of asking the user for the real values.
- Stopping the 5 Whys at "human error" instead of asking why the system allowed that error to matter.
- Writing corrective actions with no confirmed owner or date.
- Conflating "when someone noticed" with the actual start of impact.
- Writing the RCA to assign blame instead of describing the systemic gap.
