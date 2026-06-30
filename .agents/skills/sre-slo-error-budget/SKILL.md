---
name: "SLO and Error-Budget Definition"
description: "Define or review SLIs, SLOs, and error budgets for a service and codify burn-rate alerting; use when onboarding a service, setting reliability targets, or deciding whether to ship or freeze."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "devops"
tags: ["slo", "sli", "error-budget", "prometheus", "reliability"]
icon: "gauge"
prerequisites:
  - id: "promtool-bin"
    label: "promtool to validate recording/alert rules"
    check:
      kind: "binary"
      value: "promtool"
      version: ">=2.40"
    severity: "warn"
    install: "brew install prometheus"
    docs: "https://prometheus.io/docs/prometheus/latest/command-line/promtool/"
---

# SLO and Error-Budget Definition
Use this skill to define defensible SLIs/SLOs and an error budget for a service, then encode burn-rate alerts so the budget actually gates risk.

## Inputs
Service name, request/throughput profile, existing latency/error metrics, and the business tolerance for downtime. Optionally an existing `slo.yaml` or Prometheus rule file to review.

## Safety
- Anchor SLOs in user-facing SLIs (availability, latency, correctness) — not raw CPU/memory.
- Do not set a 100% target; leave a real error budget and document the rationale.
- Validate every recording and alert rule with promtool before proposing it; never push rules straight to prod.
- Keep windows and burn-rate thresholds consistent with on-call capacity.

## Workflow
1. Pick SLIs from the user journey (good events / valid events) and confirm the metrics that back them exist.
2. Propose an SLO target and rolling window (e.g. 99.9% over 28 days) and compute the resulting error budget (minutes of allowed badness).
3. Author recording rules for the SLI ratio and multi-window burn-rate (fast 5m/1h, slow 30m/6h):
   ```bash
   promtool check rules slo-rules.yaml
   ```
4. Define alert rules: page on fast burn, ticket on slow burn; verify with a unit test:
   ```bash
   promtool test rules slo-tests.yaml
   ```
5. Document the policy: what happens when the budget is exhausted (feature freeze, reliability work).

## Summary
Reports the chosen SLIs, the SLO target and error budget, the validated burn-rate alert rules, and the budget-exhaustion policy.
