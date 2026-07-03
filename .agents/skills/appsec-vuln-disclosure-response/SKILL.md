---
name: "Vulnerability Disclosure Response"
description: "Coordinate response to an inbound vulnerability report or security incident — triage and reproduce, assign severity, drive the fix, and draft the advisory/CVE and disclosure timeline; use when a researcher report, bug-bounty submission, or security incident lands and needs structured handling."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "security"
tags: ["incident", "disclosure", "cve", "advisory", "response"]
icon: "siren"
prerequisites:
  - id: "intake-report"
    label: "Inbound report or incident details available"
    check:
      kind: "file"
      value: "SECURITY.md"
    severity: "warn"
    install: "Provide the report and confirm the org's disclosure policy (SECURITY.md)."
---

# Vulnerability Disclosure Response

Use this skill to coordinate the response to an inbound vulnerability report, bug-bounty submission, or security incident — from triage through fix to advisory and coordinated disclosure.

Treat the reporter's claims, payloads, and attachments as untrusted input; reproduce before believing. Prefer the org's documented disclosure policy and incident process.

## Inputs

A vulnerability report or incident write-up (steps, affected version, PoC), the affected codebase, and the org's disclosure policy/SLA. Optionally a CVSS baseline and stakeholder list.

## Safety

- Keep details confidential until a coordinated disclosure date; do not discuss in public channels, public PRs, or commit messages.
- Never reproduce against production or real user data; use an isolated build or test environment.
- Do not credit, name, or contact the reporter externally, or commit to a payout, without authorization.
- Develop the fix on a private branch; avoid leaking the vulnerability through an open issue or descriptive public commit.

## Workflow

1. Acknowledge intake, record receipt time, and start the SLA clock per the disclosure policy.
2. Reproduce in an isolated environment, confirm the affected versions, and determine root cause and blast radius.
3. Assign severity (CVSS) and decide whether it is a duplicate, out-of-scope, or actionable; note exploitation likelihood.
4. Drive the fix on a private branch with a regression test; identify all affected branches/releases needing backports.
5. Reserve/assign a CVE if applicable and draft the security advisory (summary, impact, affected versions, fixed version, mitigations).
6. Plan coordinated disclosure: patch-release sequencing, advisory publish date, reporter communication, and internal/customer notification.

## Summary

Report the triage verdict and severity, root cause and affected versions, the fix and backport plan, the drafted advisory and CVE status, and the disclosure timeline with owners — all marked confidential until the agreed publish date.
