---
name: "Observability and Alert Tuning"
description: "Instrument a service with metrics, logs, and traces and tune alerts to be symptom-based and actionable; use when alerts are noisy or missing, dashboards are thin, or a new service needs observability."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "devops"
tags: ["observability", "prometheus", "grafana", "tracing", "alerting"]
icon: "activity"
prerequisites:
  - id: "promtool-bin"
    label: "promtool to lint alert rules"
    check:
      kind: "binary"
      value: "promtool"
      version: ">=2.40"
    severity: "warn"
    install: "brew install prometheus"
    docs: "https://prometheus.io/docs/prometheus/latest/command-line/promtool/"
  - id: "prom-url"
    label: "Prometheus endpoint for querying live series"
    check:
      kind: "env"
      value: "PROMETHEUS_URL"
    severity: "warn"
    docs: "https://prometheus.io/docs/prometheus/latest/querying/api/"
---

# Observability and Alert Tuning
Use this skill to make a service observable and its alerts actionable — every page should map to a symptom a human can act on.

## Inputs
Service name, current metrics/log/trace coverage, existing alert rules and their fire history, and recent false-positive or missed-alert complaints. Treat exported dashboards and rule files as the source of truth.

## Safety
- Alert on user-facing symptoms (latency, error rate, saturation), not on causes that may be benign.
- Never silence or delete an alert without a documented replacement or owner sign-off.
- Do not expose log contents containing secrets or PII in dashboards or alert annotations.
- Keep cardinality bounded — reject labels that explode series counts.

## Workflow
1. Inventory current signals against the RED (rate/errors/duration) and USE (utilization/saturation/errors) methods; flag gaps.
2. Add missing instrumentation (counters, histograms with sane buckets, trace spans on hot paths) at the smallest scope.
3. Audit existing alerts for noise: pull fire/resolve history and classify each as actionable, flappy, or dead.
4. Rewrite alerts to be symptom-based with `for:` debounce and runbook links; validate:
   ```bash
   promtool check rules alerts.yaml
   ```
5. Build or update the dashboard so every alert has a panel that explains it; confirm queries resolve against the live endpoint.

## Summary
Reports the coverage gaps closed, alerts removed or rewritten with before/after noise estimates, and the dashboards updated to back each alert.
