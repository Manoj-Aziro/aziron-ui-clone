---
name: "Delivery Health & Flow Metrics Report"
description: "Produce an agile delivery health report — velocity trend, sprint burndown, cycle time, throughput, WIP, and predictability — with plain-language insights and risk flags; use for a sprint or release readout, or when stakeholders ask whether delivery is on track."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["scrum", "metrics", "velocity", "jira", "flow"]
icon: "bar-chart"
prerequisites:
  - id: "atlassian-token"
    label: "Atlassian API token for Jira access"
    check:
      kind: "env"
      value: "ATLASSIAN_API_TOKEN"
    severity: "warn"
    install: "Create a token at id.atlassian.com/manage-profile/security/api-tokens and export ATLASSIAN_API_TOKEN"
    docs: "https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/"
---

# Delivery Health & Flow Metrics Report

Use this skill to turn raw Jira sprint data into an honest read on delivery health and flow, with insight and risk flags rather than vanity numbers.

Treat metrics as signals to interpret in context, not targets to optimize. Never weaponize per-person numbers. Respect the team's estimation unit and board workflow.

## Inputs

Accept the board or project key, the date or sprint range to analyze, the estimation unit (points or item count), committed-vs-completed targets, and any release or deadline to assess against.

## Safety

- Report team-level flow metrics; do not rank or single out individuals' velocity or cycle time.
- Never expose tokens, customer PII, or confidential details pulled from issues.
- State assumptions and data gaps (missing estimates, mid-sprint scope churn) instead of silently smoothing them over.
- This skill is read-and-report only; do not modify issues, boards, or sprints.

## Workflow

1. Pull the analysis window with `searchJiraIssuesUsingJql` (e.g. `project = ABC AND sprint in (...)`), reading status, estimate, and transition timestamps.
2. Compute the core metrics: velocity trend over recent sprints, completed-vs-committed predictability, cycle time and throughput, current WIP, and scope-change rate.
3. Interpret each metric in plain language — distinguish a trend from noise, and connect anomalies to known events (PTO, incidents, scope churn).
4. Flag risks against any deadline: at-current-throughput forecast for remaining scope, aging WIP, and predictability drift; recommend concrete adjustments.
5. Assemble a concise readout with a small set of charts/tables and a one-line health verdict (on track / at risk / off track) with the why.

## Summary

Report the headline health verdict, the metric set with trends, the data gaps and assumptions made, the top delivery risks, and the recommended actions to keep delivery on track.
