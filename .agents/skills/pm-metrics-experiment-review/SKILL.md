---
name: "Post-Launch Metrics & Experiment Review"
description: "Review post-launch product metrics and A/B experiment results — trends, segment cuts, statistical reads, and recommended actions — to use for weekly/monthly reviews, investigating a spike or drop, or calling an experiment."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "data"
tags: ["metrics", "analytics", "experiment", "ab-test", "kpi"]
icon: "bar-chart"
---

# Post-Launch Metrics & Experiment Review
Use this skill to turn raw post-launch metrics and experiment data into a scorecard, an honest statistical read, and recommended actions.

## Inputs
- A metrics export (CSV/JSON), dashboard snapshot, or experiment results table, plus the targets/baselines and the period under review.
- Optional: segment dimensions, experiment design (variants, allocation, primary metric, MDE), and the launch or change being evaluated.

## Safety
- Distinguish correlation from causation; do not attribute a movement to a launch without a control or clear counterfactual.
- Respect statistical rigor — do not call an experiment a winner before the pre-registered sample/duration is met or while peeking inflates false positives.
- Never present a metric without its denominator, time window, and segment; flag data-quality gaps rather than glossing over them.

## Workflow
1. Confirm each metric's definition, window, and denominator; reconcile against the stated target/baseline.
2. Compute period-over-period trends and flag movements beyond normal variance, separating signal from seasonality.
3. Cut key metrics by segment (cohort, platform, plan, geo) to localize where a change originated.
4. For experiments, verify the design held (balanced allocation, no SRM), then read the primary metric with effect size and confidence interval, not just a p-value.
5. Check guardrail metrics for unintended regressions before recommending any rollout decision.
6. Diagnose notable spikes/drops with a short hypothesis list and the cheapest validation for each.
7. Translate findings into a scorecard (status vs target) and ranked, owner-assigned recommended actions.

## Summary
Reports a metrics scorecard against targets, trend and segment analysis, a rigorous experiment read with effect size/CI and guardrail checks, and prioritized recommended actions with owners.
