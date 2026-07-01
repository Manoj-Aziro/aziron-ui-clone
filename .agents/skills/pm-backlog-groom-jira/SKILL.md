---
name: "Backlog Grooming for Jira"
description: "Groom and refine a product backlog in Jira — clarify, split, estimate-prep, and prioritize issues — to use when preparing for sprint planning or cleaning up a stale, ambiguous backlog."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["jira", "backlog", "grooming", "refinement", "agile"]
icon: "list-checks"
prerequisites:
  - id: "atlassian-token"
    label: "Atlassian/Jira API access configured"
    check:
      kind: "env"
      value: "ATLASSIAN_API_TOKEN"
    severity: "warn"
    install: "Create an API token at id.atlassian.com and export ATLASSIAN_API_TOKEN, or connect the Atlassian MCP."
    docs: "https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/"
---

# Backlog Grooming for Jira
Use this skill to refine a Jira backlog into a clean, prioritized, sprint-ready set of well-formed issues.

## Inputs
- A Jira project key or JQL query (e.g. `project = ABC AND statusCategory != Done ORDER BY rank`), plus the upcoming sprint goal or theme.
- Optional: team velocity, definition-of-ready, and labels/components used for triage.

## Safety
- Read and propose before writing: never bulk-edit, transition, or delete issues without explicit approval of the change list.
- Preserve issue history and links; surface duplicates for human confirmation rather than auto-closing them.
- Do not auto-assign or change story points if the team owns estimation — prepare the issue, let the team size it.

## Workflow
1. Pull the backlog via JQL using the Jira MCP (searchJiraIssuesUsingJql) and read each issue's summary, description, and acceptance criteria.
2. Flag issues that fail definition-of-ready: vague title, missing acceptance criteria, no value statement, or stale (>90 days untouched).
3. For oversized or compound stories, propose a split into independently shippable sub-stories with draft acceptance criteria.
4. Detect likely duplicates and dependency chains; propose links (blocks/relates) for confirmation.
5. Rank against the sprint goal and rewrite weak issues to be ready (clear title, Given/When/Then criteria, value statement).
6. After approval, apply edits via editJiraIssue / createIssueLink and label the refined set as ready.

## Summary
Reports a refinement report: issues made ready, splits proposed, duplicates/dependencies surfaced, and a ranked sprint-ready candidate list — with all writes gated on explicit approval.
