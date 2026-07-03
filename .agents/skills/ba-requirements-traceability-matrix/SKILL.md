---
name: "Requirements Traceability Matrix"
description: "Build or audit a Requirements Traceability Matrix (RTM) linking business requirements to stories, designs, test cases, and defects; use to detect coverage gaps, orphaned requirements, and scope drift before a release gate."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["traceability", "rtm", "coverage", "requirements", "audit"]
icon: "table"
prerequisites:
  - id: "jira-token"
    label: "Atlassian/Jira API token"
    check:
      kind: "env"
      value: "ATLASSIAN_API_TOKEN"
    severity: "warn"
    install: "Create a token at id.atlassian.com → Security → API tokens, then export ATLASSIAN_API_TOKEN"
    docs: "https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/"
---

# Requirements Traceability Matrix

Use this skill to construct or audit an RTM that connects each requirement to its stories, design, test cases, and defects, so coverage gaps surface before a release gate.

Treat tracker data as the source of truth for links; do not assert coverage that the underlying tickets do not actually reflect.

## Inputs

The requirement set (BRD IDs or epic), the project/board, the test repository or test-case source, and any existing RTM to refresh. Accept a list of requirement IDs and reconstruct links from the tracker.

## Safety

- Do not modify ticket links or statuses to make the matrix look complete; report gaps honestly.
- Never expose internal ticket fields containing secrets, customer data, or contractual terms in shared output.
- Distinguish verified links (present in the tracker) from inferred links (matched by text) in separate columns.

## Workflow

1. Enumerate requirements with stable IDs as the matrix rows.
2. Pull linked issues, stories, and test references from the tracker per requirement.
   ```bash
   curl -s -u "$ATLASSIAN_EMAIL:$ATLASSIAN_API_TOKEN" "$JIRA_BASE_URL/rest/api/3/search?jql=issuetype%20in%20(Story,Test)%20AND%20issueLinkType%20is%20not%20EMPTY"
   ```
3. Map each requirement → story → design → test case → defect, recording link source (verified vs. inferred).
4. Compute coverage flags: requirements with no story, stories with no test, tests with no result, and orphaned items with no parent requirement.
5. Highlight bidirectional gaps — both uncovered requirements (forward) and unmapped work (backward) indicating scope drift.
6. Output the RTM as a structured table plus a gap summary ranked by release risk.

## Summary

Report the traceability matrix, coverage percentage, the list of uncovered requirements and orphaned items, scope-drift findings, and links that need human verification.
