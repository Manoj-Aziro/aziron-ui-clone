---
name: roadmap-prioritization
description: Use when prioritizing a backlog of initiatives for the next planning cycle
category: product
kit: product-manager
role: Product Manager
provider: aziron
---

# Roadmap Prioritization (Aziron)

## Overview

Scores a backlog of candidate initiatives using RICE (Reach, Impact, Confidence, Effort), sequences them into a proposed roadmap, and documents the trade-offs behind anything deprioritized — so the ordering is auditable instead of gut-feel. `aziron skill install roadmap-prioritization` already verified the `git` prerequisite below before this skill was deployed.

## When to Use

- A new planning cycle (quarter, sprint, release train) needs a backlog reduced to a sequenced roadmap.
- Stakeholders disagree about what should ship next and want a consistent scoring method to settle it.
- A previously prioritized roadmap needs re-justifying after new initiatives were added or context changed.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (the scoring sheet and roadmap doc are tracked as docs-as-code in the repo)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

This is a scoring/documentation skill, not a tool-driven one — `git` is the only dependency, since the scoring sheet and resulting roadmap are versioned in the repo alongside prior cycles.

## Workflow

Follow these steps directly in your editor and shell — there's no separate coding-agent tool involved once the skill is installed.

1. Collect the candidate list: gather every initiative under consideration for the cycle (backlog doc, issue tracker export, or prior roadmap's "not yet scheduled" section) into one flat list before scoring anything.
2. Score each initiative on RICE:
   - **Reach** — number of users/customers affected per time period, as a count, not a word like "a lot."
   - **Impact** — effect per user when reached, on a fixed scale: 3 = massive, 2 = high, 1 = medium, 0.5 = low, 0.25 = minimal.
   - **Confidence** — percentage reflecting how much evidence backs the Reach/Impact numbers: 100% = data-backed, 80% = medium confidence, 50% = mostly a guess.
   - **Effort** — person-weeks/months to ship, from the team that would actually do the work.
3. Compute `RICE = (Reach x Impact x Confidence) / Effort` for every initiative.
4. Sort descending by RICE score for a first-pass sequence, then sanity-check against hard constraints (dependencies, fixed external dates, compliance deadlines) and re-order where a constraint legitimately overrides the raw score.
5. Document the sequenced roadmap with each initiative's score breakdown, and write a one- to two-sentence trade-off note for every initiative that got deprioritized or cut, referencing its score or the constraint that bumped it.
6. Commit the scoring sheet and roadmap doc to the repo (`git add`, `git commit`) so the reasoning is versioned and diffable against the next cycle's re-prioritization.

Compact scoring + roadmap template:

```markdown
# Roadmap: <Cycle Name>

## RICE Scoring
| Initiative | Reach | Impact | Confidence | Effort | RICE | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| <initiative 1> | <n> | <0.25-3> | <%> | <person-weeks> | <computed> | |

## Sequenced Roadmap
1. <Initiative> — RICE <score> — <one-line rationale>
2. <Initiative> — RICE <score> — <one-line rationale>

## Deprioritized / Cut
- <Initiative>: RICE <score> — <why it didn't make the cut, or which constraint deprioritized it>
```

## Common Mistakes

- Scoring Impact or Confidence in prose ("pretty confident") instead of the fixed numeric scale — scores stop being comparable across initiatives.
- Letting Effort estimates come from the most optimistic person in the room instead of the team actually doing the work.
- Re-ordering the roadmap after scoring to match a pre-existing opinion, without recording why the score was overridden.
- Dropping an initiative from the list silently instead of recording it with a trade-off note — it resurfaces every planning cycle as "did we ever consider this?"
- Treating the RICE score as precise math rather than a relative-ranking aid — two initiatives within a few points of each other are effectively tied and other factors should decide the order.
