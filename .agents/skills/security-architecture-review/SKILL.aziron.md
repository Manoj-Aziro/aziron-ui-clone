---
name: security-architecture-review
description: Use when reviewing a new service's architecture for security gaps before it ships
category: security
kit: security-engineer
role: Security Engineer
provider: aziron
---

# Security Architecture Review (Aziron)

## Overview

Runs a structured pre-ship review of a new service's architecture — authn/authz boundaries, data classification, and dependency/secrets posture — and produces a sign-off checklist that a security engineer signs before the service ships. `aziron skill install security-architecture-review` already verified `git` is available before this skill was deployed.

## When to Use

- A new service or major feature is architecturally complete and scheduled to ship, and needs a security sign-off gate.
- An existing service's architecture changed enough (new external integration, new data store, new admin surface) to warrant a fresh review rather than relying on a stale prior sign-off.
- A security engineer is asked to approve a design doc or RFC before implementation is greenlit.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to commit the review checklist and sign-off record)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

This is a documentation-driven review — the only hard prerequisite is `git`, needed to commit the resulting checklist and sign-off record.

## Workflow

1. **Authn/authz boundary review**: for every entry point, confirm who is allowed to call it, how identity is established, and whether authorization is checked at the right layer. Flag any endpoint reachable without an explicit, reviewed auth check.
2. **Data classification check**: enumerate every data type the service stores, processes, or transmits, classify it (public/internal/confidential/PII/PCI/secrets), and confirm encryption and retention match the classification for anything above "internal."
3. **Secrets & dependency posture check**: confirm the service has actually run a dependency vulnerability scan and a secrets scan with no open high/critical findings — install and run `sast-dependency-scanning` and `secrets-scanning-and-remediation` from this kit first if they haven't been, rather than signing off on an assumption.
4. **Threat model check**: confirm a threat model exists (via `threat-modeling-workshop`) and its High/High findings are mitigated or explicitly risk-accepted with a named owner.
5. Compile findings into a sign-off checklist (`security-review-<service>.md`) with one row per check area, status (Pass / Pass-with-follow-up / Blocked), and specific notes.
6. Any "Blocked" item stops the ship; "Pass-with-follow-up" requires a ticket and a target date before sign-off.
7. Commit the checklist and record the sign-off (name, date) in the doc itself. For teams running this as part of a release pipeline, wire "checklist committed with no Blocked rows" into the release gate rather than relying on a manual glance.

## Common Mistakes

- Reviewing the architecture diagram in isolation without checking the actual deployed configuration.
- Skipping data classification because "it's just metadata" — enumerate first, classify second.
- Rubber-stamping the dependency/secrets posture check instead of confirming those kit skills' scans were actually run and are currently clean.
- Signing off without a threat model behind the review.
- Treating sign-off as informal instead of a committed, dated, named record.
