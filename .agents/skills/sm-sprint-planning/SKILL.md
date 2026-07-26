---
name: "Sprint Planning Orchestration"
description: "Plan a sprint end to end — compute capacity from availability, draft a sprint goal, select a committed scope against velocity, and seed the sprint backlog; use when kicking off a sprint or rescoping after carryover or PTO changes."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["scrum", "jira", "sprint", "planning", "capacity"]
icon: "calendar-check"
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

# Sprint Planning Orchestration

Use this skill to plan a sprint end to end: capacity, goal, scope, and a seeded sprint backlog the team can commit to.

Treat ticket data and team-supplied availability as inputs to validate, not facts to assume. Respect the team's existing board, sprint cadence, and estimation unit (points or days).

## Inputs

Accept the board or project key, sprint length, per-member availability and PTO, recurring meeting load, last 3 sprints' velocity, the prioritized Ready backlog, and any mandatory carryover.

## Safety

- Do not start or close sprints, move issues into an active sprint, or change assignees without explicit human approval.
- Never expose individual compensation data, health/PTO reasons, or tokens; reference availability only as capacity numbers.
- Plan to a sustainable load — do not over-commit beyond rolling velocity; flag stretch items separately from the commitment.
- Keep scope changes confined to the named upcoming sprint; never alter historical sprints.

## Workflow

1. Compute net capacity per member: working days in the sprint minus PTO, minus a meeting/ceremony overhead factor, times focus factor; sum to a team capacity figure.
2. Pull velocity history and the Ready backlog via `searchJiraIssuesUsingJql`; read top candidates with `getJiraIssue` and confirm each meets the Definition of Ready.
3. Draft a single, outcome-focused sprint goal, then select the smallest scope that achieves it within capacity, accounting for mandatory carryover first.
4. Produce the proposed sprint backlog as a table (key, summary, points, owner-suggestion, commit vs stretch) and a confidence call-out for risk items and dependencies.
5. On approval, attach issues to the sprint and post the goal and plan as a comment with `addCommentToJiraIssue`; otherwise hand the plan back for planning-meeting review.

## Summary

Report the sprint goal, committed vs stretch scope with totals, capacity-vs-load math, key risks and dependencies, and any actions applied versus deferred to the team.
