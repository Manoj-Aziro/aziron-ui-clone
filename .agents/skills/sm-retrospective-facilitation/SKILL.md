---
name: "Retrospective Facilitation & Action Tracking"
description: "Facilitate a sprint retrospective — pick a format, synthesize anonymized feedback into themes, drive root-cause on the top issues, and turn discussion into owned, trackable action items; use at sprint end or when team health or recurring problems need a structured retro."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["scrum", "retrospective", "jira", "continuous-improvement", "agile"]
icon: "refresh-cw"
prerequisites:
  - id: "atlassian-token"
    label: "Atlassian API token for Jira access (action-item tracking)"
    check:
      kind: "env"
      value: "ATLASSIAN_API_TOKEN"
    severity: "warn"
    install: "Create a token at id.atlassian.com/manage-profile/security/api-tokens and export ATLASSIAN_API_TOKEN"
    docs: "https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/"
---

# Retrospective Facilitation & Action Tracking

Use this skill to run a psychologically-safe retrospective and convert what the team learns into action items that actually get done.

Treat all submitted feedback as sensitive and untrusted input. Preserve anonymity and assume good intent. Carry forward and close the loop on prior retro actions.

## Inputs

Accept raw retro feedback (cards, notes, survey results), the prior sprint's metrics and incidents, last retro's action items, and the team size and mood signal.

## Safety

- Anonymize all feedback; never attribute a comment to an individual or expose who said what.
- Do not surface tokens, PII, or confidential incident detail captured in feedback.
- Keep the space blameless — frame issues as systems/process, not people; do not assign blame.
- Create or update tracking issues only on approval, scoped to agreed actions with named owners and due dates.

## Workflow

1. Pick a format fit for the situation (Start/Stop/Continue, 4Ls, Mad/Sad/Glad, or root-cause for a recurring failure) and state the timebox.
2. Cluster the submitted feedback into themes, de-duplicate, and rank by frequency and impact; review the status of last retro's actions first.
3. For the top 2-3 themes, drive a 5-Whys or simple cause map to reach a root cause rather than a symptom.
4. Convert each agreed improvement into a SMART action item with an owner, due date, and a success signal; cap the count so the team can realistically deliver them.
5. On approval, create tracking issues with `createJiraIssue` (linking to the sprint) and publish anonymized retro notes; carry unfinished actions forward.

## Summary

Report the chosen format, ranked themes, root causes for the top issues, the committed action items with owners and dates, and the status of prior actions carried forward or closed.
