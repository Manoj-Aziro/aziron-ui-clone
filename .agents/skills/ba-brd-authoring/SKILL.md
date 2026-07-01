---
name: "Business Requirements Document"
description: "Author or update a Business Requirements Document (BRD) with scope, objectives, stakeholders, functional and non-functional requirements, and assumptions; use when a discovery phase needs a sign-off-ready requirements baseline."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "docs"
tags: ["brd", "requirements", "documentation", "baseline"]
icon: "file-text"
prerequisites:
  - id: "confluence-base"
    label: "Confluence base URL"
    check:
      kind: "env"
      value: "CONFLUENCE_BASE_URL"
    severity: "warn"
    install: "Set CONFLUENCE_BASE_URL to your wiki, e.g. https://yourorg.atlassian.net/wiki"
    docs: "https://developer.atlassian.com/cloud/confluence/rest/v2/"
---

# Business Requirements Document

Use this skill to produce a sign-off-ready Business Requirements Document from elicitation outputs, or to revise an existing BRD against new information.

Prefer the organization's existing BRD template and section ordering; do not invent a structure when one exists.

## Inputs

Elicitation notes or a needs list, the project scope statement, stakeholder roster, success metrics, and any existing BRD to revise. Accept a problem statement alone and flag missing sections.

## Safety

- Do not mark a BRD `Approved`; that status belongs to a named approver, not the author.
- Never include credentials, internal hostnames, or customer PII in the document body.
- Keep every requirement uniquely IDed and atomic; split compound "and/or" statements rather than merging them.
- Preserve the version history; append a changelog entry instead of overwriting prior versions.

## Workflow

1. Assemble the BRD skeleton: purpose, scope (in/out), stakeholders, business objectives with measurable success criteria, current vs. future state.
2. Write functional requirements as atomic `BR-###` statements, each with a rationale and source link.
3. Write non-functional requirements (performance, security, availability, compliance) with quantified thresholds, not adjectives.
4. Record assumptions, constraints, and dependencies in dedicated tables with owners.
5. Add an acceptance/approval section listing approvers and a sign-off log; leave statuses blank for humans to set.
6. Validate completeness: every objective traces to at least one requirement, and every requirement has a verifiable acceptance condition.
7. Publish or export when requested; otherwise return the draft for review.
   ```bash
   curl -s -u "$CONFLUENCE_EMAIL:$ATLASSIAN_API_TOKEN" "$CONFLUENCE_BASE_URL/rest/api/space"
   ```

## Summary

Report the BRD draft or diff, the requirement count by type, unresolved assumptions and dependencies, traceability gaps found, and the approvers still pending sign-off.
