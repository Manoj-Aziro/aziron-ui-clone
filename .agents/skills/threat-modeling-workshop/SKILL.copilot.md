---
name: threat-modeling-workshop
description: Use when designing a new service or feature that handles sensitive data or crosses trust boundaries, before implementation locks in the architecture
category: security
kit: security-engineer
role: Security Engineer
provider: copilot
---

# Threat Modeling Workshop (GitHub Copilot)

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

Open the design doc and the relevant integration code (auth middleware, external API clients) in the editor; run git through the VS Code integrated terminal ("Run in Terminal"), confirming each command with the user before execution.

1. Read the design doc/RFC and the codebase's real integration points, then draw the data-flow diagram: external entities, processes, data stores, data flows, and every point where trust level changes.
2. For each element touching a trust boundary, apply STRIDE — Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege.
3. For every threat found, record description, affected element, exploitability, impact, existing mitigation, and proposed mitigation; walk this table past the user rather than finalizing it alone.
4. Prioritize by impact × likelihood with the user; anything High/High is blocking and needs a named mitigation owner or an explicit, user-approved risk acceptance.
5. Create `threat-model.md` next to the design doc with the DFD, STRIDE table, and prioritized mitigation list.
6. Commit through the integrated terminal: `git add threat-model.md && git commit -m "Add threat model for <feature>"`, after confirming the repo's review conventions with the user.

## Common Mistakes

- Drafting the STRIDE table from memory instead of opening the actual auth and integration code — real trust boundaries are often not where the architecture diagram implies.
- Skipping Repudiation because "we trust our own team" — audit-logging gaps are exactly what turns a routine incident into an unattributable one.
- Producing an unprioritized wall of forty threats that nobody acts on — rank with the user and cut down to what's genuinely High/High.
- Finalizing risk prioritization and mitigation ownership without the user's input — business impact and team ownership aren't inferable from code alone.
- Running `git commit` from the terminal panel without checking whether the repo expects the doc to go through review first.
