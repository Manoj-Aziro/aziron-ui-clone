---
name: product-requirements-authoring
description: Use when starting a new feature that needs a PRD before engineering scoping
category: product
kit: product-manager
role: Product Manager
provider: claude
---

# Product Requirements Authoring (Claude Code)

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

Use Bash for `git` commands, Read to check for an existing PRD convention, and Write to create the new document from the template.

1. Confirm placement: use Bash (`git log --oneline -- docs/prd` or equivalent) to find an existing PRD directory convention; use Read on a prior PRD if one exists to match its structure. Create the directory if this is the first PRD.
2. Draft the problem statement. **Stop and ask the user** for the actual problem, affected users, and why-now — do not invent a problem statement from guessing at the codebase; a PRD's premise has to come from the person who owns the initiative.
3. Define goals as outcomes (not features) and explicit non-goals with the user, then write them up — propose a draft, but confirm scope boundaries with the user rather than assuming them.
4. Write user stories as "As a `<role>`, I want `<capability>`, so that `<outcome>`," each with concrete Given/When/Then acceptance criteria.
5. Propose success metrics and ask the user to confirm the baseline and target values — don't fabricate a baseline number; if it isn't known yet, write "TBD — needs baseline measurement" rather than a made-up figure.
6. Capture open questions and decisions still needed, each with an owner and due date.
7. Use Write to save the document (e.g. `docs/prd/<slug>.md`), then Bash to commit it on a feature branch (`git add`, `git commit`). Report the file path back to the user before they circulate it for review.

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

- Inventing a problem statement, target metric value, or scope boundary instead of asking the user — a PRD written entirely from codebase inference has no actual product judgment behind it.
- Writing solutions instead of problems in the goals section ("build a dashboard" instead of "give X visibility into Y").
- Skipping non-goals — reviewers assume scope creep is intended if it isn't explicitly excluded.
- Filling in a plausible-sounding baseline metric instead of writing "TBD" when the real number isn't known.
- Committing the PRD and treating it as final without the user reviewing the drafted problem statement and goals first.
