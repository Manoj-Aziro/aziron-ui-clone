---
name: system-design-doc-authoring
description: Use when a significant new system or service needs a design doc before implementation
category: architecture
kit: architect
role: Architect
provider: copilot
---

# System Design Doc Authoring (GitHub Copilot)

## Overview

Produces a structured design doc — problem/context, considered alternatives with tradeoffs, chosen approach, failure modes, and rollout plan — before code is written for a significant new system or service, so the approach can be challenged while it's still cheap to change.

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

## Workflow

Run git commands through the VS Code integrated terminal ("Run in Terminal") and author the doc directly in the editor, confirming each git command with the user before execution.

1. Check whether a docs location already exists (`docs/design/`, `rfcs/`) using the file explorer or terminal; if not, ask the user where design docs should live rather than inventing a convention.
2. Create a branch: `git checkout -b design/<system-name>` in the terminal.
3. Create the doc file in the editor from the skeleton below, starting with Problem/Context — a crisp problem statement is what every alternative gets compared against.
4. Fill in "Considered Alternatives" with at least two real options (including "do nothing" or "extend existing system X") and concrete tradeoffs — cost, complexity, latency, blast radius — grounded in the actual workspace code, not a generic guess.
5. Fill in "Chosen Approach", "Failure Modes" (dependency down, malformed input, load spike, mid-rollout rollback), and "Rollout Plan" (phasing, success metrics, rollback trigger).
6. Commit via the terminal and report the doc's path and branch to the user — do not open or merge the PR without their explicit go-ahead; sign-off is theirs.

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
- Letting inline code-completion suggestions write generic alternatives instead of grounding them in the actual workspace architecture.
- Merging or opening the PR unilaterally instead of handing the drafted doc back to the user for sign-off.
