---
name: slo-error-budget-management
description: Use when a service needs SLIs/SLOs defined or reviewed, or its error-budget burn-rate alerts need to be set up or retuned
category: sre
kit: sre
role: Site Reliability Engineer
provider: aziron
---

# SLO Error-Budget Management (Aziron)

## Overview

Guides defining or reviewing a service's SLIs and SLOs, and configuring multi-window burn-rate alerts against the resulting error budget, so on-call gets paged for budget-threatening degradation rather than for noise. `aziron skill install slo-error-budget-management` already checked for `curl` before this skill was deployed — this document is what to do next.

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

1. Pick the SLI(s) that reflect user-perceived health — typically availability (successful vs. total requests) and latency (requests under a threshold vs. total). Example PromQL for an HTTP service:
   ```
   sum(rate(http_requests_total{job="checkout",code!~"5.."}[5m]))
   / sum(rate(http_requests_total{job="checkout"}[5m]))
   ```
2. Set the SLO target from actual historical performance and business tolerance, not aspiration — e.g. 99.9% availability over a rolling 30-day window (~43 minutes of allowed downtime/month). If the `curl` precheck warned, install it now or pull history through the Prometheus/Grafana UI instead: `curl -s 'http://<prometheus>/api/v1/query_range?query=<sli_query>&start=<30d_ago>&end=<now>&step=1h'`.
3. Compute the error budget: `1 - SLO target` (e.g. a 99.9% target leaves a 0.1% budget, ~43 minutes/month). Track budget burn over the window, not just the current-instant SLI value.
4. Define multi-window, multi-burn-rate alerts so a fast, severe burn pages immediately while a slow burn only tickets. Example Prometheus rules for a 99.9% monthly SLO (0.1% budget):
   ```yaml
   - alert: ErrorBudgetBurnFast
     expr: |
       (sum(rate(http_requests_total{job="checkout",code=~"5.."}[5m]))
        / sum(rate(http_requests_total{job="checkout"}[5m]))) > (14.4 * 0.001)
       and
       (sum(rate(http_requests_total{job="checkout",code=~"5.."}[1h]))
        / sum(rate(http_requests_total{job="checkout"}[1h]))) > (14.4 * 0.001)
     for: 2m
     labels: {severity: page}
   - alert: ErrorBudgetBurnSlow
     expr: |
       (sum(rate(http_requests_total{job="checkout",code=~"5.."}[6h]))
        / sum(rate(http_requests_total{job="checkout"}[6h]))) > (6 * 0.001)
       and
       (sum(rate(http_requests_total{job="checkout",code=~"5.."}[3d]))
        / sum(rate(http_requests_total{job="checkout"}[3d]))) > (6 * 0.001)
     for: 15m
     labels: {severity: ticket}
   ```
   (14.4x and 6x are the standard fast/slow burn-rate multiplier pair for a 30-day SLO; recompute for a different target or window.)
5. Validate the rules and roll them out: `promtool check rules slo-alerts.yml`, then deploy/reload through the normal Prometheus config pipeline. Add or confirm a Grafana panel showing remaining budget over the SLO window.
6. After 1-2 weeks, review actual burn and false-positive rate; retune thresholds/windows rather than leaving a noisy alert live.

## Common Mistakes

- Setting the SLO target to 99.99% "to be safe" without checking whether current performance or infrastructure supports it — guarantees a permanently exhausted budget and alert fatigue.
- Alerting on the raw SLI dropping below target instead of on burn rate — a single 5-minute blip fires a page for something that consumes a tiny fraction of the 30-day budget.
- Using only a single-window burn-rate alert — short-window-only misses slow leaks, long-window-only delays detection of fast burns. Use both.
- Never revisiting the SLO once set — traffic patterns and dependencies change, and an SLO that isn't reviewed quarterly drifts from reality.
