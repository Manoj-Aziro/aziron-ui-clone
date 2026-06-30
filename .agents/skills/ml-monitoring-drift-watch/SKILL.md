---
name: "ML Monitoring & Drift Detection"
description: "Instruments a deployed model for data/prediction drift, performance decay, and alerting, and triages alerts to a retrain/rollback decision. Use to set up monitoring or investigate a live model regression."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "ml"
tags: ["mlops", "monitoring", "drift", "observability", "alerting"]
icon: "activity"
prerequisites:
  - id: "python3"
    label: "Python 3.10+"
    check:
      kind: "binary"
      value: "python3"
      version: ">=3.10"
    severity: "block"
    install: "Install via pyenv or your OS package manager"
  - id: "metrics-backend"
    label: "Metrics/telemetry backend reachable"
    check:
      kind: "env"
      value: "MONITORING_ENDPOINT"
    severity: "warn"
    install: "Set MONITORING_ENDPOINT (Prometheus, Evidently, or your APM) or use a local store"
---

# ML Monitoring & Drift Detection
Use this skill to instrument a live model for drift and performance decay, and to triage alerts into a concrete retrain-or-rollback decision.

Distinguish input drift (features changing) from concept drift (label relationship changing) from a pipeline bug; the fix differs for each.

## Inputs
The deployed model and its training distribution reference, a stream or sample of production inputs/predictions, delayed ground-truth labels if available, baseline metrics from evaluation, and alert thresholds.

## Safety
- Never log raw PII from production traffic; monitor distributions and hashed identifiers only.
- Do not auto-trigger a retrain or rollback; surface the recommendation for human approval.
- Tune thresholds against historical data to avoid alert fatigue; document each threshold's basis.
- Treat a sudden metric cliff as a likely pipeline/upstream bug before assuming model decay.

## Workflow
1. Define the monitoring contract: track input feature distributions, prediction distribution, latency/error rate, and (when labels arrive) live accuracy versus the eval baseline.
2. Compute drift signals against the training reference: PSI / KL divergence per feature, KS tests, and prediction-distribution shift using Evidently or a scripted check.
3. Wire dashboards and alerts: emit metrics to Prometheus/Grafana or Evidently, set thresholds with sane debounce windows, and route alerts to the on-call channel.
4. On an alert, triage: confirm it is not an upstream/pipeline change (schema, null spike, feature outage) before attributing it to drift.
5. Quantify impact: estimate performance delta on recently-labeled data and decide whether it breaches the service objective.
6. Recommend an action with evidence: monitor, rollback to the prior model, or schedule a retrain on fresh data; record the rationale.

## Summary
Reports the monitored signals and current drift/performance status, which features or slices drifted, the suspected cause (input drift, concept drift, or pipeline bug), and a recommended action awaiting human approval.
