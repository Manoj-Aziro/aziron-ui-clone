---
name: threat-modeling-workshop
description: Use when designing a new service or feature that handles sensitive data or crosses trust boundaries, before implementation locks in the architecture
category: security
kit: security-engineer
role: Security Engineer
provider: claude
---

# Threat Modeling Workshop (Claude Code)

## Overview

Facilitates a structured STRIDE-based threat modeling session for a new service or feature: map its trust boundaries and data flows, enumerate threats per element, prioritize by risk, and produce a written threat-model document before implementation begins.

## When to Use

- A new service, feature, or integration will handle sensitive data (PII, credentials, payment data, health data) or cross a trust boundary (public internet, a third-party API, a less-trusted network zone).
- The design doc / RFC has a rough architecture and data flow, but code hasn't been written yet.
- An existing service is changing its trust boundaries — a new external integration, a new auth model, a new data store, a new admin surface.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to commit the threat-model document)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

## Workflow

Use Read/Grep to find the actual design doc, RFC, or existing integration code for this feature — do not reconstruct trust boundaries from memory. Use Write to author `threat-model.md`. Use Bash only for the final `git add`/`git commit`.

1. Read the design doc/RFC and Grep the codebase for the feature's real integration points (auth middleware, external API clients, data-access layers). From these, draw the data-flow diagram: external entities, processes, data stores, data flows, and every point where trust level changes.
2. For each element touching a trust boundary, apply STRIDE — Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege.
3. For every threat found, record description, affected element, exploitability, impact, existing mitigation, and proposed mitigation. Present this table to the user for their input rather than finalizing it unilaterally — they know the business context you don't.
4. Prioritize by impact × likelihood with the user; anything High/High is blocking and needs a named mitigation owner or an explicit, user-approved risk acceptance.
5. Use Write to create `threat-model.md` next to the design doc with the DFD, STRIDE table, and prioritized mitigation list.
6. Use Bash to commit: `git add threat-model.md && git commit -m "Add threat model for <feature>"`. Confirm with the user before committing if the repo has protected-branch or review-required conventions.

## Common Mistakes

- Drafting the STRIDE table from memory instead of Reading/Grepping the actual auth and integration code — real trust boundaries are often not where the architecture diagram implies.
- Skipping Repudiation because "we trust our own team" — audit-logging gaps are exactly what turns a routine incident into an unattributable one.
- Producing an unprioritized wall of forty threats that nobody acts on — rank with the user and cut down to what's genuinely High/High.
- Finalizing risk prioritization and mitigation ownership without the user's input — business impact and team ownership aren't inferable from code alone.
- Committing `threat-model.md` without checking whether the repo expects it to go through review first, same as any other doc change.
