---
name: security-architecture-review
description: Use when reviewing a new service's architecture for security gaps before it ships
category: security
kit: security-engineer
role: Security Engineer
provider: codex
---

# Security Architecture Review (Codex CLI)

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

## Workflow

Use Codex's sandboxed shell exec to inspect the actual routing, auth middleware, and deployment config — architecture diagrams drift from what's really deployed. Use exec to check whether the dependency/secrets scans have actually run recently. Use `apply_patch` to author the checklist. The final sign-off decision belongs to the human security engineer, not to you — present findings and a recommendation, don't self-approve.

1. Search the routing/middleware code for every entry point and confirm identity establishment and authorization checks against what the design doc claims — flag any mismatch.
2. Inspect data models/schemas and any data-flow docs to enumerate data types and classify them; confirm encryption and retention match classification for anything above "internal."
3. Check whether `sast-dependency-scanning` and `secrets-scanning-and-remediation` have been run recently for this service (recent scan artifacts, CI status) — if not, say so plainly rather than assuming clean.
4. Check whether a threat model exists (`threat-model.md` from `threat-modeling-workshop`) and whether its High/High findings are resolved or explicitly accepted.
5. Use `apply_patch` to produce `security-review-<service>.md` with one row per check area, status, and notes — then present it to the user/security engineer for their actual sign-off rather than marking it approved yourself.
6. Any "Blocked" item stops the ship; don't soften a Blocked finding to Pass-with-follow-up to be agreeable.
7. Once the human reviewer signs off, run `git add`/`git commit` via exec with their name and date recorded in the doc.

## Common Mistakes

- Trusting the architecture diagram over the actual routing/auth code — inspect the real implementation via exec, don't just read the design doc.
- Skipping data classification because "it's just metadata."
- Assuming the dependency/secrets scans are clean instead of checking for actual recent scan evidence.
- Signing off on the user's behalf instead of presenting findings and letting the named human reviewer grant sign-off.
- Softening a Blocked finding to avoid an awkward conversation.
