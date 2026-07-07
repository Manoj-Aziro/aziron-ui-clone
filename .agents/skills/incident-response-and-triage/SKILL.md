---
name: incident-response-and-triage
description: Use when a production incident is declared and needs severity triage, on-call escalation, and a structured communication cadence before it is resolved
category: sre
kit: sre
role: Site Reliability Engineer
---

# Incident Response and Triage

## Overview

Provides a structured severity-triage and on-call response process for a newly declared production incident, from initial classification through hand-off to a postmortem, so responders act consistently instead of improvising under pressure.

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

All three are `warn`-only: the specific on-call tool, chat client, and status-page workflow vary by organization, so the triage process itself never blocks on any one piece of tooling being present.

## Workflow

1. Classify severity immediately using fixed criteria, not gut feel:
   - **SEV1** — full outage or data loss affecting all or most customers. Open an incident bridge immediately.
   - **SEV2** — major functionality broken or degraded for a significant subset of customers. Page primary on-call.
   - **SEV3** — minor functionality broken with a workaround, limited customer impact. File a ticket, respond in business hours.
   - **SEV4** — cosmetic or internal-only issue, no customer impact. Backlog.
2. Run the initial triage checklist within the first 5 minutes:
   - Who is impacted — all customers, one region, one tenant?
   - What changed recently — check the last deploy log or change calendar for a correlated release, config change, or infra event.
   - Is there an immediate mitigation (rollback, feature flag off, failover) available before root-causing?
   - Assign Incident Commander (IC) and Communications lead by name — never leave these roles implicit.
3. Open the incident channel/bridge and post an initial status using a fixed template: severity, start time, impact, IC, next update ETA.
4. Set a communication cadence tied to severity — SEV1 every 15 minutes, SEV2 every 30 minutes, SEV3 hourly or on change. Post a "no update" update on schedule rather than going silent.
5. Escalate if impact grows, mitigation fails twice, or a SEV1 exceeds 30 minutes without a mitigation path — page the next tier or a named subject-matter expert, not "whoever's around."
6. Declare "mitigated" only once customer-facing impact has measurably stopped (verify against metrics/dashboards, not "the fix deployed"). Declare "resolved" after a monitoring window confirms no recurrence.
7. Schedule the postmortem within 1-2 business days while details are fresh; capture timeline, impact, root cause, and action items with named owners and due dates.

## Common Mistakes

- Assigning severity based on how the report sounds rather than measured customer impact, leading to under- or over-paging.
- No one explicitly holds the IC role — everyone assumes someone else is coordinating, and the response fragments.
- Declaring "resolved" the moment a fix deploys, before confirming customer-facing metrics actually recovered.
- Skipping the postmortem because the incident "wasn't that bad" — small incidents repeat and compound when the root cause is never fixed.
- Going silent between updates because "there's nothing new to say" — stakeholders escalate out of anxiety when the cadence breaks.
