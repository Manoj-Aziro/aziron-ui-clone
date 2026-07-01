---
name: "Sprint Review & Demo Prep"
description: "Prepare the sprint review — reconcile completed work against the sprint goal, build a demo script and stakeholder agenda, and draft release-note-ready highlights; use at end of sprint before the review or when assembling a demo for stakeholders."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["scrum", "review", "demo", "jira", "stakeholders"]
icon: "presentation"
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

# Sprint Review & Demo Prep

Use this skill to prepare a credible sprint review: what was committed, what actually shipped, and a demo flow stakeholders can follow.

Treat ticket statuses as claims to verify against the Definition of Done; do not present incomplete work as done. Respect the audience's level — keep it outcome-first.

## Inputs

Accept the sprint to review, the sprint goal, the Definition of Done, the stakeholder list, and optionally a Confluence space for publishing notes.

## Safety

- Do not mark issues Done or transition them to satisfy the demo; report true status only.
- Never expose tokens, credentials, or customer PII in demo scripts, screenshots, or notes.
- Distinguish shipped, demoable, and carried-over work explicitly; do not overstate completion to stakeholders.
- Publish to Confluence or send updates only on explicit approval, scoped to the named sprint.

## Workflow

1. Pull the sprint's issues with `searchJiraIssuesUsingJql` and read each with `getJiraIssue`; reconcile committed scope against current status and the Definition of Done.
2. Categorize results: shipped and demoable, done-but-not-demoable, incomplete/carryover, and de-scoped — with the reason for each carryover.
3. Build a demo script ordered by stakeholder value: per item, the user-facing outcome, who demos it, the click-path, and the goal it advances.
4. Draft a stakeholder agenda and release-note-ready highlights, plus the open questions and decisions to raise in the review.
5. On approval, publish the review notes to Confluence with `createConfluencePage` (or `updateConfluencePage`) and link them from the sprint.

## Summary

Report goal-vs-actual outcomes, the demo running order with owners, carryover with reasons, highlights for release notes, and what was published versus left in draft.
