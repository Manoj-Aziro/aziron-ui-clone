---
name: system-design-doc-authoring
description: Use when a significant new system or service needs a design doc before implementation
category: architecture
kit: architect
role: Architect
provider: aziron
---

# System Design Doc Authoring (Aziron)

## Overview

Produces a structured design doc — problem/context, considered alternatives with tradeoffs, chosen approach, failure modes, and rollout plan — before code is written for a significant new system or service, so the approach can be challenged while it's still cheap to change. `aziron skill install system-design-doc-authoring` already verified the `git` prerequisite below before this skill was deployed.

## When to Use

- A new system, service, or major subsystem is being planned and no design doc exists yet.
- Multiple viable architectures exist and the team needs a written comparison before committing to one.
- A reviewer, tech lead, or stakeholder asks "where's the design doc" before approving implementation work.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (design docs are committed and reviewed like code)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

This check blocks install: without `git` there's nowhere to branch, commit, or open a review thread for the doc.

## Workflow

1. Confirm a docs location exists in the repo (`docs/design/`, `rfcs/`, or similar); if not, create one and confirm the convention with the team before adding the first doc.
2. Create a branch for the doc: `git checkout -b design/<system-name>`.
3. Draft the doc using the skeleton below, starting with Problem/Context — a crisp problem statement is what every alternative gets compared against.
4. Fill in "Considered Alternatives" with at least two real options (including "do nothing" or "extend existing system X") and their concrete tradeoffs — cost, complexity, latency, blast radius — not just upside with no downside.
5. Fill in "Chosen Approach": which alternative won, why, and a high-level architecture description (prose or ASCII diagram is fine if no diagramming tool is available).
6. Enumerate "Failure Modes": what happens when a dependency is down, input is malformed, load spikes, or a rollback is needed mid-migration.
7. Write the "Rollout Plan": phased rollout, feature flags, success metrics, and an explicit rollback trigger.
8. Commit the doc and open a PR/review thread through your usual install-flow tooling; treat unresolved reviewer comments as blocking, the same as code review.

Design-doc skeleton:

```markdown
# <System Name> Design Doc

## Problem / Context
<!-- What's broken or missing today? Who is affected? Why now? -->

## Goals / Non-Goals
- Goals:
- Non-Goals:

## Considered Alternatives
### Option A: <name>
- Tradeoffs:
### Option B: <name>
- Tradeoffs:
### Option C: Do nothing / extend <existing system>
- Tradeoffs:

## Chosen Approach
<!-- Which option, why, and a high-level architecture description. -->

## Failure Modes
- <dependency X down>:
- <malformed input>:
- <load spike>:
- <mid-rollout rollback>:

## Rollout Plan
- Phasing:
- Success metrics:
- Rollback trigger:
```

## Common Mistakes

- Writing "Chosen Approach" first and back-filling fake alternatives to justify it — reviewers can tell, and it defeats the point of the doc.
- Skipping Failure Modes because "it won't fail" — every nontrivial system has at least a dependency-down and a load-spike case worth writing down.
- Treating the design doc as documentation-after-the-fact rather than a pre-implementation review gate — start it before writing code, not after.
- Leaving "we'll figure it out if something breaks" as the rollback plan instead of naming a concrete rollback trigger and mechanism.
