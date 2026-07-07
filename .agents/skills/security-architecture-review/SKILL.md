---
name: security-architecture-review
description: Use when reviewing a new service's architecture for security gaps before it ships
category: security
kit: security-engineer
role: Security Engineer
---

# Security Architecture Review

## Overview

Runs a structured pre-ship review of a new service's architecture — authn/authz boundaries, data classification, and dependency/secrets posture — and produces a sign-off checklist that a security engineer signs before the service ships.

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

1. **Authn/authz boundary review**: for every entry point (public API, internal RPC, admin UI, background job trigger), confirm who is allowed to call it, how identity is established (session, JWT, mTLS, service account), and whether authorization is checked at the right layer (not just "the UI hides the button"). Flag any endpoint that's reachable without an explicit, reviewed auth check.
2. **Data classification check**: enumerate every data type the service stores, processes, or transmits, and classify it (public, internal, confidential, PII, PCI, secrets). For anything above "internal," confirm encryption in transit (TLS) and at rest, and confirm retention/deletion policy matches the classification.
3. **Secrets & dependency posture check**: confirm the service has actually run — not just planned to run — a dependency vulnerability scan and a secrets scan with no open high/critical findings. Cross-reference the `sast-dependency-scanning` and `secrets-scanning-and-remediation` skills rather than re-deriving this from scratch; don't sign off on a service that hasn't cleared those gates.
4. **Threat model check**: confirm a threat model exists for this service (see `threat-modeling-workshop`) and that its High/High findings are mitigated or explicitly risk-accepted with a named owner — a review without a threat model behind it is a surface-level pass.
5. Compile findings into a sign-off checklist (`security-review-<service>.md`): one row per check area (authn/authz, data classification, dependency/secrets posture, threat model), with status (Pass / Pass-with-follow-up / Blocked) and specific notes, not just a checkbox.
6. Any "Blocked" item stops the ship; "Pass-with-follow-up" requires a ticket and a target date before sign-off is granted.
7. Commit the checklist (`git add security-review-<service>.md && git commit -m "Security architecture review: <service>"`) and record the sign-off (name, date) in the doc itself so there's an auditable trail of who approved what and when.

## Common Mistakes

- Reviewing the architecture diagram in isolation without checking the actual deployed configuration — diagrams drift from reality (an "internal-only" service that's actually reachable from the public internet due to a misconfigured load balancer).
- Skipping the data classification step because "it's just metadata" — metadata frequently turns out to include PII (emails, IPs, device IDs) once actually enumerated.
- Rubber-stamping the dependency/secrets posture check instead of confirming the other skills' scans were actually run and are currently clean.
- Signing off without a threat model behind the review — a checklist pass with no underlying STRIDE analysis misses systemic issues a per-item checklist can't surface.
- Treating sign-off as informal (a Slack thumbs-up) instead of a committed, dated, named record that survives the person who gave it leaving the team.
