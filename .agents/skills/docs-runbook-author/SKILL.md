---
name: "Operational Runbook Author"
description: "Authors and validates operational runbooks for incidents and routine procedures, with precise commands, decision branches, rollback steps, and escalation paths. Use when documenting an on-call procedure, capturing a postmortem's remediation steps, or standardizing a deploy/rollback process."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "support"
tags: ["runbook", "incident", "oncall", "operations"]
icon: "siren"
prerequisites:
  - id: "runbook-dir"
    label: "Runbooks directory exists in the repo"
    check:
      kind: "file"
      value: "docs/runbooks"
    severity: "warn"
    install: "Create a docs/runbooks/ directory to hold operational runbooks."
---

# Operational Runbook Author
Use this skill to write runbooks an on-call engineer can follow under pressure — unambiguous, command-level steps with explicit decision branches, verification, rollback, and escalation.

## Inputs
- The scenario: an incident type (alert/symptom) or a routine procedure (deploy, failover, rotation).
- The systems involved, their dashboards/logs, and the access/tooling required.
- Optional: a related postmortem, alert definition, SLOs, and the on-call/escalation rotation.

## Safety
- Mark every destructive or irreversible step (data deletion, failover, scaling to zero, secret rotation) with a bold warning and an explicit confirmation gate.
- Never embed live credentials; reference the secret store and how to obtain access. Specify least-privilege access for each step.
- Validate that every command and dashboard link resolves; flag any step that cannot be safely dry-run for human verification rather than guessing.

## Workflow
1. Define the trigger precisely: the exact alert/symptom, severity, and how to confirm this is the right runbook (disambiguation checks).
2. List prerequisites: required access/roles, tools, dashboards, and a one-line description of the system's normal state.
3. Write diagnosis steps as a decision tree — each check states the command/query, the possible results, and which branch to follow for each.
4. Write remediation steps: numbered, one action each, with the exact command, expected output, and a verification check that it worked.
5. Add a rollback/abort procedure for every change, the criteria for declaring resolution, and the escalation path (who, when, and how to page).
6. Validate non-destructive commands in a safe context, confirm links resolve, then write the runbook to `docs/runbooks/` with a metadata header (owner, severity, last-validated date).

## Summary
Reports the finished runbook with its decision tree, the destructive steps gated for confirmation, validation results for commands/links, and the escalation and rollback coverage.
