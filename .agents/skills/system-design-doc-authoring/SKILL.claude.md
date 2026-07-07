---
name: system-design-doc-authoring
description: Use when a significant new system or service needs a design doc before implementation
category: architecture
kit: architect
role: Architect
provider: claude
---

# System Design Doc Authoring (Claude Code)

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

Use the Bash tool for every git command, Read to survey any existing docs directory and related prior art first, and Write to create the design doc file itself.

1. Use Read/Bash (`ls`, `find`) to check whether a docs location already exists (`docs/design/`, `rfcs/`); if not, ask the user where design docs should live before inventing a new convention.
2. Create a branch: `git checkout -b design/<system-name>` via Bash.
3. Use Write to create the doc from the skeleton below, starting with Problem/Context — a crisp problem statement is what every alternative gets compared against.
4. Fill in "Considered Alternatives" with at least two real options (including "do nothing" or "extend existing system X") and concrete tradeoffs — cost, complexity, latency, blast radius. Read the relevant existing code/architecture first so the alternatives reflect the real system, not a guess.
5. Fill in "Chosen Approach" and "Failure Modes" (dependency down, malformed input, load spike, mid-rollout rollback) and "Rollout Plan" (phasing, success metrics, rollback trigger) using Edit to iterate on the draft.
6. Commit via Bash and report the doc's path and branch to the user — **do not** open the PR or merge without the user's go-ahead; drafting the doc is this skill's job, sign-off is theirs.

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
- Drafting alternatives from general knowledge instead of reading the actual codebase/architecture first — tradeoffs that ignore the real system aren't useful to reviewers.
- Opening or merging the PR unilaterally instead of handing the drafted doc back to the user for review sign-off.
