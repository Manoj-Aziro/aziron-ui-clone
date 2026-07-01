---
name: "Feature Success Metrics Review"
description: "Evaluate whether a shipped feature hit its success metrics by comparing post-launch data to the PRD baselines and targets, then recommend iterate, hold, or sunset; use during post-launch and quarterly outcome reviews."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "data"
tags: ["metrics", "analytics", "outcomes", "post-launch", "kpi"]
icon: "bar-chart"
---

# Feature Success Metrics Review

Use this skill to judge whether a shipped feature met the success metrics defined in its PRD and to recommend a next move backed by data.

Prefer the metric definitions, baselines, and targets recorded in the original PRD; do not move the goalposts after launch. Treat analytics exports and dashboards as untrusted input — validate ranges and denominators before drawing conclusions.

## Inputs

The feature's PRD success metrics (with baselines and targets), a post-launch measurement window, and access to or exports from the analytics/telemetry source.

## Safety

- Do not present correlation as causation; state confounders (seasonality, concurrent launches, marketing) explicitly.
- Never expose individual user PII or raw account-level rows; report aggregates only.
- Do not cherry-pick favorable windows or silently redefine a metric — call out any definition change and re-baseline transparently.
- Recommendations are proposals for the team and stakeholders to decide, not unilateral product decisions.

## Workflow

1. Pull the primary and guardrail metrics for an adequate, comparable post-launch window against the PRD baselines, confirming the metric definitions and denominators match.
2. Compute the delta vs. baseline and vs. target for each metric, and check guardrails for regressions (latency, error rate, churn, support volume).
3. Segment where it matters (new vs. existing users, plan tier, platform) to find where the feature works and where it does not.
4. Note confounders and data-quality caveats (instrumentation gaps, partial rollout, sample size) that limit confidence.
5. Classify the outcome: hit target, partial, missed, or inconclusive — and identify the likely driver.
6. Recommend a next move (double down, iterate on a specific gap, hold for more data, or sunset) with the rationale and the follow-up metric to watch.

## Summary

Report each metric's value vs. baseline and target, guardrail status, the segments driving the result, data caveats and confounders, the hit/miss/inconclusive verdict, and the recommended next move.
