---
name: slo-error-budget-management
description: Use when a service needs SLIs/SLOs defined or reviewed, or its error-budget burn-rate alerts need to be set up or retuned
category: sre
kit: sre
role: Site Reliability Engineer
provider: codex
---

# SLO Error-Budget Management (Codex CLI)

## Overview

Guides defining or reviewing a service's SLIs and SLOs, and configuring multi-window burn-rate alerts against the resulting error budget, so on-call gets paged for budget-threatening degradation rather than for noise. Codex can query Prometheus, draft the SLI/SLO analysis, and write the alert-rule file locally — actually deploying the reloaded rule set to a live Prometheus/Alertmanager is a separate, human-confirmed step outside the sandbox.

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

Run `curl`/`promtool` through Codex's sandboxed shell exec tool, and use `apply_patch` for the alert-rule YAML and dashboard-as-code files.

1. Pick the SLI(s) that reflect user-perceived health — availability and/or latency ratios. Ask the user for the exact metric names/labels in their Prometheus if they aren't obvious from the repo's existing dashboards or alert rules.
2. Pull recent history via shell exec: `curl -s 'http://<prometheus>/api/v1/query_range?query=<sli_query>&start=<30d_ago>&end=<now>&step=1h'` (network access may need to be explicitly enabled in the sandbox profile — ask the user if the call fails outright). Use the result to ground the proposed SLO target in actual performance.
3. Compute the error budget (`1 - SLO target`) and state it in concrete units (minutes/month) so the human can sanity-check it.
4. Write the multi-window, multi-burn-rate alert rules to a YAML file in the repo's existing Prometheus rules directory (mirror its existing structure/labels rather than inventing a new format) — fast-burn window pages, slow-burn window tickets.
5. Validate via shell exec: `promtool check rules <file>.yml`. Fix any syntax errors before proceeding.
6. Stop here and hand off to the human for the actual deploy: reloading a live Prometheus, merging a GitOps PR, or updating a shared Grafana dashboard are changes to production monitoring infrastructure, outside what the sandboxed exec tool should perform unattended.
7. If asked to review burn/false-positive rate after the fact, pull the alert history via `curl` against Prometheus/Alertmanager rather than assuming the rule behaved as designed.

## Common Mistakes

- Setting the SLO target to 99.99% "to be safe" without checking whether current performance or infrastructure supports it — guarantees a permanently exhausted budget and alert fatigue.
- Alerting on the raw SLI dropping below target instead of on burn rate — a single 5-minute blip fires a page for something that consumes a tiny fraction of the 30-day budget.
- Using only a single-window burn-rate alert instead of a fast+slow pair.
- Attempting to reload or push the new alert rules to a live Prometheus instance from inside the sandbox instead of routing the change through the team's review/deploy process.
- Proposing an SLO target without pulling actual historical data first — an unsupported number gets re-litigated in the next review anyway.
