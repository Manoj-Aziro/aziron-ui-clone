---
name: slo-error-budget-management
description: Use when a service needs SLIs/SLOs defined or reviewed, or its error-budget burn-rate alerts need to be set up or retuned
category: sre
kit: sre
role: Site Reliability Engineer
provider: copilot
---

# SLO Error-Budget Management (GitHub Copilot)

## Overview

Guides defining or reviewing a service's SLIs and SLOs, and configuring multi-window burn-rate alerts against the resulting error budget, so on-call gets paged for budget-threatening degradation rather than for noise. Copilot can query Prometheus, draft the SLI/SLO analysis, and write the alert-rule file locally — actually deploying the reloaded rule set to a live Prometheus/Alertmanager is a separate, human-confirmed step.

## When to Use

- A service has no formal SLO yet and a target needs to be set from actual traffic/latency/error data.
- Existing SLO alerts are too noisy (paging on blips) or too quiet (missing real burn), and the burn-rate windows need revisiting.
- A postmortem or roadmap discussion needs to reference remaining error budget to decide whether to prioritize reliability work over features.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "curl",
      "label": "curl installed (for querying the Prometheus and Grafana HTTP APIs)",
      "check": {"kind": "binary", "value": "curl"},
      "severity": "warn",
      "install": "https://curl.se/download.html",
      "docs": "https://prometheus.io/docs/prometheus/latest/querying/api/"
    }
  ]
}
```

This is a light, `warn`-only precheck: the skill is primarily analysis and PromQL/YAML authoring, and `curl` is only needed to pull historical data to ground the SLO target in reality.

## Workflow

Run `curl`/`promtool` through the VS Code integrated terminal ("Run in Terminal"), confirming each command with the user; use the editor for the alert-rule YAML and dashboard-as-code files.

1. Pick the SLI(s) that reflect user-perceived health — availability and/or latency ratios. Ask the user for the exact metric names/labels in their Prometheus if they aren't obvious from the workspace's existing dashboards or alert rules.
2. Pull recent history in the terminal: `curl -s 'http://<prometheus>/api/v1/query_range?query=<sli_query>&start=<30d_ago>&end=<now>&step=1h'`, and use it to ground the proposed SLO target in actual performance rather than proposing a round number unsupported by data.
3. Compute the error budget (`1 - SLO target`) and state it in concrete units (minutes/month) so the human can sanity-check it.
4. Edit or create the multi-window, multi-burn-rate alert rules in the workspace's existing Prometheus rules directory (mirror its existing structure/labels rather than inventing a new format) — fast-burn window pages, slow-burn window tickets.
5. Validate in the terminal: `promtool check rules <file>.yml`. Fix any syntax errors before proceeding.
6. Stop here and hand off to the human for the actual deploy: reloading a live Prometheus, merging a GitOps PR, or updating a shared Grafana dashboard are changes to production monitoring infrastructure and should go through the team's normal review/deploy path, not be applied directly by Copilot.
7. If asked to review burn/false-positive rate after the fact, pull the alert history via `curl` against Prometheus/Alertmanager rather than assuming the rule behaved as designed.

## Common Mistakes

- Setting the SLO target to 99.99% "to be safe" without checking whether current performance or infrastructure supports it — guarantees a permanently exhausted budget and alert fatigue.
- Alerting on the raw SLI dropping below target instead of on burn rate — a single 5-minute blip fires a page for something that consumes a tiny fraction of the 30-day budget.
- Using only a single-window burn-rate alert instead of a fast+slow pair.
- Reloading or pushing the new alert rules to a live Prometheus instance directly instead of routing the change through the team's review/deploy process.
- Proposing an SLO target without pulling actual historical data first — an unsupported number gets re-litigated in the next review anyway.
