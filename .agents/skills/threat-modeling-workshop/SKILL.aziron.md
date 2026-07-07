---
name: threat-modeling-workshop
description: Use when designing a new service or feature that handles sensitive data or crosses trust boundaries, before implementation locks in the architecture
category: security
kit: security-engineer
role: Security Engineer
provider: aziron
---

# Threat Modeling Workshop (Aziron)

## Overview

Facilitates a structured STRIDE-based threat modeling session for a new service or feature: map its trust boundaries and data flows, enumerate threats per element, prioritize by risk, and produce a written threat-model document before implementation begins. `aziron skill install threat-modeling-workshop` already verified `git` is available before this skill was deployed.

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

This is a documentation-driven workshop — the only hard prerequisite is `git`, needed to commit the resulting threat-model document alongside the design doc.

## Workflow

1. Draw the data-flow diagram (DFD): list every **external entity** (end user, third-party API, another internal service), **process** (the service/feature and its major components), **data store** (database, cache, queue, object storage), and **data flow** (the arrows connecting them). Mark every point where trust level changes as a trust boundary.
2. For each element that touches a trust boundary, apply STRIDE systematically — Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege.
3. For every threat identified, record: description, affected element, exploitability (Low/Med/High), impact (Low/Med/High), existing mitigation (if any), and proposed mitigation.
4. Prioritize by impact × likelihood. Anything landing High/High is a blocking finding — it must be mitigated, or explicitly risk-accepted by a named owner, before ship.
5. Write `threat-model.md` next to the design doc: include the DFD, the full STRIDE table, and the prioritized mitigation list with owners and target dates.
6. Commit it and link it from the design doc or PR description. If this workshop surfaces gaps that belong to another security-engineer kit skill — missing dependency scanning, no secrets hygiene, no architecture sign-off — hand those off to `sast-dependency-scanning`, `secrets-scanning-and-remediation`, or `security-architecture-review` respectively rather than trying to close them here.

## Common Mistakes

- Modeling only the happy-path architecture diagram and skipping the trust boundaries that matter most — auth handoffs, third-party calls, admin backdoors.
- Skipping Repudiation because "we trust our own team" — audit-logging gaps are exactly what turns a routine incident into an unattributable one.
- Producing an unprioritized wall of forty threats that nobody acts on — always rank and cut down to what's genuinely High/High before circulating.
- Running the workshop after the service is already built, when trust boundaries are baked into the code and expensive to change.
- Treating "risk accepted" as the end of the process — every accepted risk needs a named owner and a re-review date, not just a checkbox.
