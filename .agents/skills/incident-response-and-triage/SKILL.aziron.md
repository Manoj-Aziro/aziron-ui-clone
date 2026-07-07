---
name: incident-response-and-triage
description: Use when a production incident is declared and needs severity triage, on-call escalation, and a structured communication cadence before it is resolved
category: sre
kit: sre
role: Site Reliability Engineer
provider: aziron
---

# Incident Response and Triage (Aziron)

## Overview

Provides a structured severity-triage and on-call response process for a newly declared production incident, from initial classification through hand-off to a postmortem, so responders act consistently instead of improvising under pressure. `aziron skill install incident-response-and-triage` already ran the prerequisite checks below before this skill was deployed — this document is what to do next.

## When to Use

- A production incident is just declared and needs a severity level (SEV1-4) assigned before an approach is decided.
- An on-call engineer is paged and needs a triage checklist covering scope, impact, and immediate mitigation options.
- Multiple people or teams are responding and need a communication cadence and explicit ownership to avoid duplicated or contradictory updates.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "oncall-tool-api-key",
      "label": "On-call platform API key configured (PagerDuty, Opsgenie, or equivalent)",
      "check": {"kind": "env", "value": "PAGERDUTY_API_KEY"},
      "severity": "warn",
      "docs": "https://developer.pagerduty.com/docs/rest-api-quickstart"
    },
    {
      "id": "curl",
      "label": "curl installed (for querying on-call/status-page HTTP APIs)",
      "check": {"kind": "binary", "value": "curl"},
      "severity": "warn",
      "install": "https://curl.se/download.html",
      "docs": "https://curl.se/docs/"
    },
    {
      "id": "git",
      "label": "git installed (for checking recent deploys and writing the postmortem)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "warn",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

All three are `warn`-only and were checked at install time — the specific on-call tool, chat client, and status-page workflow vary by organization, so `aziron skill install` never blocks on any one piece of tooling being missing.

## Workflow

1. If the `oncall-tool-api-key` warning fired during install, note that this skill's triage steps don't require it directly — it only matters if you later wire an `aziron` automation to auto-page. Proceed with manual triage regardless.
2. Classify severity immediately using fixed criteria, not gut feel:
   - **SEV1** — full outage or data loss affecting all or most customers. Open an incident bridge immediately.
   - **SEV2** — major functionality broken or degraded for a significant subset of customers. Page primary on-call.
   - **SEV3** — minor functionality broken with a workaround, limited customer impact. File a ticket, respond in business hours.
   - **SEV4** — cosmetic or internal-only issue, no customer impact. Backlog.
3. Run the initial triage checklist within the first 5 minutes: who is impacted, what changed recently (`git log --oneline -20` against the deploy branch), is there an immediate mitigation, and who is IC/Comms by name.
4. Open the incident channel/bridge and post an initial status using a fixed template: severity, start time, impact, IC, next update ETA.
5. Set a communication cadence tied to severity — SEV1 every 15 minutes, SEV2 every 30 minutes, SEV3 hourly or on change. Post a "no update" update on schedule rather than going silent.
6. Escalate if impact grows, mitigation fails twice, or a SEV1 exceeds 30 minutes without a mitigation path.
7. Declare "mitigated" only once customer-facing impact has measurably stopped; declare "resolved" after a monitoring window confirms no recurrence.
8. Schedule the postmortem within 1-2 business days; capture timeline, impact, root cause, and action items with named owners and due dates.

## Common Mistakes

- Assigning severity based on how the report sounds rather than measured customer impact, leading to under- or over-paging.
- No one explicitly holds the IC role — everyone assumes someone else is coordinating, and the response fragments.
- Declaring "resolved" the moment a fix deploys, before confirming customer-facing metrics actually recovered.
- Skipping the postmortem because the incident "wasn't that bad" — small incidents repeat and compound when the root cause is never fixed.
- Going silent between updates because "there's nothing new to say" — stakeholders escalate out of anxiety when the cadence breaks.
