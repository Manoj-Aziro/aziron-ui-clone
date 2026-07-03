---
name: "User Stories & Acceptance Criteria"
description: "Decompose requirements into INVEST-compliant user stories with Gherkin acceptance criteria and create or update the corresponding backlog tickets; use during backlog refinement or when translating a BRD into sprint-ready work."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["user-stories", "gherkin", "backlog", "jira", "acceptance"]
icon: "ticket"
prerequisites:
  - id: "jira-token"
    label: "Atlassian/Jira API token"
    check:
      kind: "env"
      value: "ATLASSIAN_API_TOKEN"
    severity: "warn"
    install: "Create a token at id.atlassian.com → Security → API tokens, then export ATLASSIAN_API_TOKEN"
    docs: "https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/"
  - id: "jira-project"
    label: "Target Jira project key"
    check:
      kind: "env"
      value: "JIRA_PROJECT_KEY"
    severity: "warn"
    install: "Set JIRA_PROJECT_KEY to the project you write stories into, e.g. PROJ"
---

# User Stories & Acceptance Criteria

Use this skill to break requirements into INVEST-compliant user stories, each with testable Gherkin acceptance criteria, and to draft the matching backlog tickets.

Work from confirmed requirements; if a story depends on an open question, draft it but flag the dependency rather than guessing the answer.

## Inputs

A BRD section, feature description, or epic; the target backlog/project; the user personas involved; and any existing stories to refine. Accept a single requirement and produce one or more stories.

## Safety

- Do not create, transition, or close tickets in the tracker without explicit approval; default to drafting locally first.
- Never invent acceptance criteria for behavior not stated or confirmed; mark gaps as open questions.
- Keep stories vertically sliced and independent; split stories larger than a sprint instead of padding estimates.

## Workflow

1. Identify the persona, capability, and value for each slice; write `As a / I want / so that` statements.
2. Test each story against INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable) and split where it fails.
3. Write acceptance criteria in Gherkin: `Given / When / Then`, covering happy path, edge cases, and error states.
4. Add definition-of-ready notes: dependencies, designs, data, and non-functional constraints.
5. Confirm the target project's issue types and required fields before drafting tickets.
   ```bash
   curl -s -u "$ATLASSIAN_EMAIL:$ATLASSIAN_API_TOKEN" "$JIRA_BASE_URL/rest/api/3/issue/createmeta?projectKeys=$JIRA_PROJECT_KEY&expand=projects.issuetypes.fields"
   ```
6. Present the story set with links back to source requirements; create tickets only after the user approves.

## Summary

Report the drafted stories with acceptance criteria, INVEST splits made, open dependencies, the source-requirement links, and any tickets created or left as drafts.
