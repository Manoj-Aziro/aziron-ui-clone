---
name: threat-modeling-workshop
description: Use when designing a new service or feature that handles sensitive data or crosses trust boundaries, before implementation locks in the architecture
category: security
kit: security-engineer
role: Security Engineer
---

# Threat Modeling Workshop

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

This is a documentation-driven workshop — the only hard prerequisite is `git`, needed to commit the resulting threat-model document alongside the design doc.

## Workflow

1. Draw the data-flow diagram (DFD): list every **external entity** (end user, third-party API, another internal service), **process** (the service/feature and its major components), **data store** (database, cache, queue, object storage), and **data flow** (the arrows connecting them). Mark every point where trust level changes — public internet → load balancer, service → third-party API, unauthenticated → authenticated zone, application → privileged admin path — as a trust boundary.
2. For each element that touches a trust boundary, apply STRIDE systematically:
   - **S**poofing — can an attacker impersonate a user, service, or process here?
   - **T**ampering — can data in transit or at rest be modified without detection?
   - **R**epudiation — can an action happen without a reliable audit trail tying it to an actor?
   - **I**nformation Disclosure — can data reach a party that shouldn't see it?
   - **D**enial of Service — can this element be overwhelmed or exhausted?
   - **E**levation of Privilege — can an actor end up with more access than intended?
3. For every threat identified, record: description, affected element, exploitability (Low/Med/High), impact (Low/Med/High), existing mitigation (if any), and proposed mitigation.
4. Prioritize by impact × likelihood. Anything landing High/High is a blocking finding — it must be mitigated, or explicitly risk-accepted by a named owner, before ship.
5. Write `threat-model.md` next to the design doc: include the DFD (diagram, mermaid, or plain ASCII), the full STRIDE table, and the prioritized mitigation list with owners and target dates.
6. Commit it — `git add threat-model.md && git commit -m "Add threat model for <feature>"` — and link it from the design doc or PR description so reviewers see it before approving the architecture.

## Common Mistakes

- Modeling only the happy-path architecture diagram and skipping the trust boundaries that matter most — auth handoffs, third-party calls, admin backdoors.
- Skipping Repudiation because "we trust our own team" — audit-logging gaps are exactly what turns a routine incident into an unattributable one.
- Producing an unprioritized wall of forty threats that nobody acts on — always rank and cut down to what's genuinely High/High before circulating.
- Running the workshop after the service is already built, when trust boundaries are baked into the code and expensive to change.
- Treating "risk accepted" as the end of the process — every accepted risk needs a named owner and a re-review date, not just a checkbox.
