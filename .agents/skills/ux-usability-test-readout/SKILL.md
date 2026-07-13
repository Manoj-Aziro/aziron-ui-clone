---
name: "Usability Test Plan & Readout"
description: "Plans a moderated or unmoderated usability test and converts session findings into severity-ranked issues with fixes and a SUS/completion scorecard; use in the evaluative stage to validate a prototype or shipped flow."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["ux", "usability", "testing", "evaluation", "metrics"]
icon: "clipboard-check"
---

# Usability Test Plan & Readout

Use this skill to design a usability test around realistic tasks and then turn raw session observations into a prioritized, fixable findings report.

## Inputs

The prototype or live flow under test, the user tasks/goals to evaluate, target participant profile, and the test mode (moderated/unmoderated). For the readout: session notes, recordings or observations, task outcomes, and any survey scores.

## Safety

- Tie every finding to observed behavior with a session/participant reference; never invent results.
- Distinguish usability issues from preference or single-participant noise.
- Pseudonymize participants and redact PII from clips, quotes, and the report.
- Recommend, do not auto-apply, design changes; severity claims must reflect observed impact.

## Workflow

1. Plan stage: define 3-6 task scenarios with explicit success criteria, a think-aloud instruction, and the metrics to capture (completion, time-on-task, error count, SUS).
2. Set the participant target and write the pre/post questions, including SUS if used.
3. Readout stage: log each session's task outcomes (success/partial/fail), errors, and notable moments with timestamps.
4. Aggregate task metrics into a scorecard (completion rate, average time, error rate, SUS score).
5. Cluster observations into discrete usability issues; rate each by severity (cosmetic, minor, major, critical) using frequency x impact.
6. Recommend a concrete fix for each issue and tag the owner area (copy, layout, flow, system feedback).
7. Highlight what worked well and call out any tasks that need a re-test after fixes.

## Summary

Reports the task-and-metrics test plan plus a readout with a quantitative scorecard, severity-ranked issues with recommended fixes, and re-test candidates.
