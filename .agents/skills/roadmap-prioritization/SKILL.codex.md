---
name: roadmap-prioritization
description: Use when prioritizing a backlog of initiatives for the next planning cycle
category: product
kit: product-manager
role: Product Manager
provider: codex
---

# Roadmap Prioritization (Codex CLI)

## Overview

Scores a backlog of candidate initiatives using RICE (Reach, Impact, Confidence, Effort), sequences them into a proposed roadmap, and documents the trade-offs behind anything deprioritized — so the ordering is auditable instead of gut-feel.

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

## Workflow

Read the backlog/roadmap docs and run `git` via Codex's sandboxed shell exec tool; write the scoring sheet and roadmap doc with `apply_patch`. Everything here is local (no network), so it runs fine inside the default sandbox.

1. Collect every candidate initiative from the backlog doc, issue tracker export, or prior roadmap's "not yet scheduled" section into one flat list.
2. Score each initiative on RICE (Reach as a count, Impact on the fixed 0.25-3 scale, Confidence as a percentage, Effort in person-weeks). Tell the user which Reach/Impact/Effort numbers you had to assume versus which came from the repo, and ask them to confirm or correct the assumed ones — don't fabricate a plausible figure and present it as solid.
3. Compute `RICE = (Reach x Impact x Confidence) / Effort` for every initiative with a complete set of inputs.
4. Sort descending by RICE for a first-pass sequence, then ask the user about hard constraints (dependencies, fixed dates, compliance deadlines) you can't verify from the repo, and re-order where a constraint overrides the score.
5. Use `apply_patch` to write the sequenced roadmap doc with each score breakdown and a trade-off note for every deprioritized/cut initiative.
6. Commit the scoring sheet and roadmap doc via shell exec (`git add`, `git commit`) so the reasoning is versioned.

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

- Fabricating a Reach, Impact, or Effort number instead of flagging the assumption to the user — an invented score looks authoritative but is worse than none.
- Scoring Impact or Confidence in prose ("pretty confident") instead of the fixed numeric scale.
- Re-ordering the roadmap after scoring to match a pre-existing opinion without recording why the score was overridden.
- Dropping an initiative from the list silently instead of recording it with a trade-off note.
- Treating the RICE score as precise math rather than a relative-ranking aid — initiatives within a few points of each other are effectively tied.
