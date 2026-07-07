---
name: incident-root-cause-analysis
description: Use when a production incident is resolved and needs a formal root-cause writeup
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: codex
---

# Incident Root Cause Analysis (Codex CLI)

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

Run `git log` correlation through Codex's sandboxed shell exec; use `apply_patch` to write the final RCA file. The sandbox has no access to monitoring dashboards, incident-channel history, or paging systems, so those must come from files the user provides or facts the user states directly — never fabricate them.

1. Gather raw material: `git log --since=<window> --until=<window> --oneline` (and deploy logs) to correlate deploys with the incident window; read any incident export or monitoring dump the user has placed in the workspace. If no such file exists, ask the user for the key timestamps directly rather than estimating.
2. Reconstruct a minute-by-minute timeline in one consistent timezone (UTC).
3. Run the 5 Whys from the proximate trigger down to the systemic cause, stopping only at a process/design gap a corrective action can address — push past "human error" to why the system let it matter.
4. List contributing factors separately from the root cause.
5. Draft corrective actions and ask the user to confirm or supply the owner and target date for each.
6. Write the RCA document from the template below via `apply_patch`, save it alongside the team's other incident docs (ask if the location is unclear), and report it back to the user for review before calling it final.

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

- Fabricating timestamps, impact figures, or owner names instead of asking the user, since the sandbox has no access to the real incident/monitoring systems.
- Stopping the 5 Whys at "human error" instead of asking why the system allowed that error to matter.
- Writing corrective actions with no confirmed owner or date.
- Conflating "when someone noticed" with the actual start of impact.
- Writing the RCA to assign blame instead of describing the systemic gap.
