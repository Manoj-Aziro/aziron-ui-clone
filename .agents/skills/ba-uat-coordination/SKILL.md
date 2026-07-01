---
name: "UAT Plan & Coordination"
description: "Plan User Acceptance Testing — derive UAT scenarios from acceptance criteria, build the test script and entry/exit criteria, and track results and defect triage; use before a release when business sign-off is required."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["uat", "acceptance", "release", "sign-off", "test-plan"]
icon: "clipboard-check"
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

# UAT Plan & Coordination

Use this skill to plan User Acceptance Testing, derive business-readable test scenarios from acceptance criteria, and coordinate execution, defect triage, and sign-off.

UAT validates against agreed acceptance criteria, not implementation detail; keep scenarios in business language the testers actually use.

## Inputs

The scope under test (epic, release, or story set) with acceptance criteria, the business tester roster, the test environment and data needs, and the target sign-off date. Accept a story list and derive scenarios.

## Safety

- Do not declare UAT passed or release-ready; sign-off is a named business owner's decision, not the author's.
- Never use production PII as test data; specify masked or synthetic datasets.
- Confirm the UAT environment is non-production before scheduling destructive scenarios.
- Keep defect severity assignment evidence-based; do not downgrade blockers to hit a date.

## Workflow

1. Define UAT scope, entry criteria (build deployed, data ready, defects below threshold), and exit/sign-off criteria.
2. Derive test scenarios directly from each story's acceptance criteria, covering happy path, edge, and negative cases.
3. Write each scenario as numbered steps with explicit expected results and the required test data.
4. Assign scenarios to business testers and set a realistic execution window against the sign-off date.
5. During execution, log outcomes (pass/fail/blocked) and raise defects with severity, steps to reproduce, and evidence.
   ```bash
   curl -s -u "$ATLASSIAN_EMAIL:$ATLASSIAN_API_TOKEN" "$JIRA_BASE_URL/rest/api/3/search?jql=labels=UAT%20AND%20statusCategory!=Done%20ORDER%20BY%20priority%20DESC"
   ```
6. Triage open defects against exit criteria and produce a sign-off package: results summary, open risks, and the pending approver.

## Summary

Report the UAT plan with entry/exit criteria, the scenario set and assignments, execution results, the open-defect triage against exit criteria, and the sign-off readiness with the approver still pending.
