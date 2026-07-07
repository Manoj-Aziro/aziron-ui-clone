---
name: roadmap-prioritization
description: Use when prioritizing a backlog of initiatives for the next planning cycle
category: product
kit: product-manager
role: Product Manager
provider: claude
---

# Roadmap Prioritization (Claude Code)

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

Use Read to gather the existing backlog/roadmap docs, Bash for `git` commands, and Write to produce the scoring sheet and roadmap doc.

1. Use Read (or Bash + `grep`) to collect every candidate initiative from the backlog doc, issue tracker export, or prior roadmap's "not yet scheduled" section into one flat list.
2. Score each initiative on RICE (Reach as a count, Impact on the fixed 0.25-3 scale, Confidence as a percentage, Effort in person-weeks). **Stop and ask the user** for any Reach/Impact/Effort number you don't have solid evidence for — do not fabricate a plausible-looking figure; write "needs input" instead and flag it in your summary.
3. Compute `RICE = (Reach x Impact x Confidence) / Effort` for every initiative with a complete set of inputs.
4. Sort descending by RICE for a first-pass sequence, then ask the user about any hard constraints (dependencies, fixed dates, compliance deadlines) you can't verify from the repo alone, and re-order where a constraint overrides the score.
5. Use Write to produce the sequenced roadmap doc with each score breakdown, and a trade-off note for every deprioritized/cut initiative.
6. Use Bash to commit the scoring sheet and roadmap doc (`git add`, `git commit`) so the reasoning is versioned.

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

- Fabricating a Reach, Impact, or Effort number instead of asking the user or marking it "needs input" — an invented score is worse than no score, since it looks authoritative.
- Scoring Impact or Confidence in prose ("pretty confident") instead of the fixed numeric scale.
- Re-ordering the roadmap after scoring to match a pre-existing opinion without recording why the score was overridden.
- Dropping an initiative from the list silently instead of recording it with a trade-off note.
- Treating the RICE score as precise math rather than a relative-ranking aid — initiatives within a few points of each other are effectively tied.
