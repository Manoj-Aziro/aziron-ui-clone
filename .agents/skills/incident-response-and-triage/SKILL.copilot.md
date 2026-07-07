---
name: incident-response-and-triage
description: Use when a production incident is declared and needs severity triage, on-call escalation, and a structured communication cadence before it is resolved
category: sre
kit: sre
role: Site Reliability Engineer
provider: copilot
---

# Incident Response and Triage (GitHub Copilot)

## Overview

Provides a structured severity-triage and on-call response process for a newly declared production incident, from initial classification through hand-off to a postmortem, so responders act consistently instead of improvising under pressure. Copilot assists the human Incident Commander (IC) — it drafts, checks, and summarizes; it never pages on-call, posts to the incident channel, or declares severity on its own authority.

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

Run diagnostic commands through the VS Code integrated terminal ("Run in Terminal"), confirming each command with the user before execution; use the editor only to draft text for the human to send.

1. Help classify severity by gathering evidence, then state the recommended severity (SEV1-4) and rationale for the human IC to confirm — do not declare severity unilaterally:
   - **SEV1** — full outage or data loss affecting all or most customers.
   - **SEV2** — major functionality broken or degraded for a significant subset of customers.
   - **SEV3** — minor functionality broken with a workaround, limited customer impact.
   - **SEV4** — cosmetic or internal-only issue, no customer impact.
2. Run the initial triage checklist in the terminal panel: `git log --oneline -20` to find what changed recently, and `curl -s <status/health endpoint>` to confirm current impact. Summarize who is impacted and what changed — do not guess.
3. Draft the initial incident status update (severity, start time, impact, IC, next update ETA) in the editor for the human to copy into the incident channel — Copilot has no channel-posting access.
4. Track the communication cadence (SEV1 every 15 min, SEV2 every 30 min, SEV3 hourly) and remind the user when an update is due; draft each update but let the human post it.
5. If asked to help escalate, identify who the next tier or named SME should be from the runbook/on-call schedule and surface that name — do not attempt to page anyone directly, even if `PAGERDUTY_API_KEY` is set in the workspace.
6. Help verify "mitigated" and "resolved" by checking the relevant dashboards/metrics via the terminal (e.g. `curl` against a metrics API) rather than accepting "the fix deployed" at face value.
7. Draft the postmortem document (timeline, impact, root cause, action items with owners) from the incident channel history and deploy log the human provides, saving it as a file the user reviews before it's shared — leave the "resolved" declaration and owner assignments to the human.

## Common Mistakes

- Declaring severity or "resolved" status as if Copilot has the authority to do so — always phrase these as recommendations for the human IC to confirm.
- Treating "the fix deployed" as proof of mitigation without checking a dashboard/metric in the terminal first.
- Attempting to use a configured `PAGERDUTY_API_KEY` to actually trigger a page — this skill drafts and informs, it does not escalate on its own.
- Fabricating "who's impacted" or "what changed" without running the diagnostic commands first.
- Skipping the postmortem draft because the incident "wasn't that bad" — small incidents repeat and compound when the root cause is never captured.
