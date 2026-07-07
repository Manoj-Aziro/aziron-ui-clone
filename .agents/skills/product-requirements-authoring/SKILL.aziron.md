---
name: product-requirements-authoring
description: Use when starting a new feature that needs a PRD before engineering scoping
category: product
kit: product-manager
role: Product Manager
provider: aziron
---

# Product Requirements Authoring (Aziron)

## Overview

Produces a complete, reviewable Product Requirements Document (PRD) for a new feature or initiative — problem, goals, user stories, success metrics, open questions — as a docs-as-code file committed to the repo before engineering scoping begins. `aziron skill install product-requirements-authoring` already verified the `git` prerequisite below before this skill was deployed.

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

This is a document-authoring skill, not a tool-driven one — `git` is the only dependency, since the PRD is written straight into the repo and reviewed like code.

## Workflow

Follow these steps directly in your editor and shell — there's no separate coding-agent tool involved once the skill is installed.

1. Confirm placement: check for an existing convention (`docs/prd/`, `docs/product/`, or similar) with `git log --oneline -- docs/prd` or an equivalent path; create the directory if this is the first PRD.
2. Draft the problem statement: who's affected, what's broken or missing today, why it matters now — one paragraph, no solutioning yet.
3. Define goals as outcomes, not features, and list explicit non-goals — anything a reader might reasonably assume is in scope but isn't.
4. Write user stories as "As a `<role>`, I want `<capability>`, so that `<outcome>`," each with concrete Given/When/Then acceptance criteria — not vague adjectives like "works well."
5. Define 2-4 success metrics with a current baseline and a target; a metric with no baseline can't later be shown to have moved.
6. Capture open questions and decisions still needed, each with an owner and a due date so they don't linger unresolved through the whole build.
7. Save the document (e.g. `docs/prd/<slug>.md`), commit it on a feature branch (`git add`, `git commit`), and circulate it for review before asking engineering to scope the work.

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

- Writing solutions instead of problems in the goals section ("build a dashboard" instead of "give X visibility into Y").
- Skipping non-goals — reviewers assume scope creep is intended if it isn't explicitly excluded.
- Acceptance criteria vague enough that "done" is subjective, instead of a concrete Given/When/Then.
- Success metrics with no baseline recorded — there's no way to later show the metric actually moved.
- Leaving open questions with no named owner or due date — they never get resolved before the PRD is treated as final.
