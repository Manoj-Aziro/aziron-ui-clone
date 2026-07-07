---
name: product-requirements-authoring
description: Use when starting a new feature that needs a PRD before engineering scoping
category: product
kit: product-manager
role: Product Manager
provider: codex
---

# Product Requirements Authoring (Codex CLI)

## Overview

Produces a complete, reviewable Product Requirements Document (PRD) for a new feature or initiative — problem, goals, user stories, success metrics, open questions — as a docs-as-code file committed to the repo before engineering scoping begins.

## When to Use

- A new feature or initiative is about to start and no written requirements exist yet.
- Engineering asks for a PRD before they'll size or scope the work.
- A stakeholder disagreement needs a single source of truth for problem, goals, and non-goals.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (the PRD is authored and versioned as docs-as-code in the repo)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

## Workflow

Run `git` through Codex's sandboxed shell exec tool and write the document with `apply_patch`. All steps here are local (no network), so they run fine inside the default sandbox.

1. Confirm placement: run `git log --oneline -- docs/prd` (or equivalent) via shell exec to find an existing PRD convention; read a prior PRD if one exists to match its structure. Create the directory if this is the first PRD.
2. Draft the problem statement, but tell the user the assumptions you're making about affected users and why-now, and ask them to confirm or correct before proceeding — don't fabricate the problem statement from repo inference alone.
3. Propose goals as outcomes (not features) and explicit non-goals; confirm scope boundaries with the user before finalizing.
4. Write user stories as "As a `<role>`, I want `<capability>`, so that `<outcome>`," each with concrete Given/When/Then acceptance criteria.
5. Propose success metrics and ask the user to confirm baseline and target values — write "TBD — needs baseline measurement" rather than a fabricated number if it isn't known yet.
6. Capture open questions and decisions still needed, each with an owner and due date.
7. Use `apply_patch` to save the document (e.g. `docs/prd/<slug>.md`), then commit it on a feature branch via shell exec (`git add`, `git commit`). Report the file path back to the user before they circulate it for review.

Compact PRD skeleton to start from:

```markdown
# PRD: <Feature Name>

## Problem Statement
<Who is affected, what's broken/missing, why now>

## Goals
- <Outcome 1>
- <Outcome 2>

## Non-Goals
- <Explicitly out of scope>

## User Stories
### Story 1: <short title>
As a <role>, I want <capability>, so that <outcome>.

**Acceptance Criteria**
- Given <context>, when <action>, then <result>.
- Given <context>, when <action>, then <result>.

## Success Metrics
| Metric | Baseline | Target |
| --- | --- | --- |
| <metric 1> | <current value> | <target value> |

## Open Questions
| Question | Owner | Due |
| --- | --- | --- |
| <question> | <name> | <date> |
```

## Common Mistakes

- Inventing a problem statement, target metric value, or scope boundary instead of flagging the assumption to the user — a PRD written entirely from sandboxed repo inference has no real product judgment behind it.
- Writing solutions instead of problems in the goals section ("build a dashboard" instead of "give X visibility into Y").
- Skipping non-goals — reviewers assume scope creep is intended if it isn't explicitly excluded.
- Filling in a plausible-sounding baseline metric instead of writing "TBD" when the real number isn't known.
- Committing the PRD and treating it as final without the user reviewing the drafted problem statement and goals first.
