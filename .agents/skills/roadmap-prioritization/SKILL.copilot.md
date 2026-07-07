---
name: roadmap-prioritization
description: Use when prioritizing a backlog of initiatives for the next planning cycle
category: product
kit: product-manager
role: Product Manager
provider: copilot
---

# Roadmap Prioritization (GitHub Copilot)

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

Open the backlog/roadmap docs in the workspace editor and run `git` commands through the VS Code integrated terminal.

1. Collect every candidate initiative from the backlog doc, issue tracker export, or prior roadmap's "not yet scheduled" section into one flat list, using the editor and workspace search.
2. Score each initiative on RICE (Reach as a count, Impact on the fixed 0.25-3 scale, Confidence as a percentage, Effort in person-weeks). Ask the user in chat for any Reach/Impact/Effort number that isn't backed by something in the workspace — don't fabricate a plausible figure; mark it "needs input" instead.
3. Compute `RICE = (Reach x Impact x Confidence) / Effort` for every initiative with a complete set of inputs.
4. Sort descending by RICE for a first-pass sequence, then confirm any hard constraints (dependencies, fixed dates, compliance deadlines) with the user and re-order where a constraint overrides the score.
5. Write the sequenced roadmap doc with each score breakdown and a trade-off note for every deprioritized/cut initiative, directly in the workspace editor.
6. Commit the scoring sheet and roadmap doc via the terminal (`git add`, `git commit`) so the reasoning is versioned.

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

- Fabricating a Reach, Impact, or Effort number instead of asking the user or marking it "needs input" — an invented score looks authoritative but is worse than none.
- Scoring Impact or Confidence in prose ("pretty confident") instead of the fixed numeric scale.
- Re-ordering the roadmap after scoring to match a pre-existing opinion without recording why the score was overridden.
- Dropping an initiative from the list silently instead of recording it with a trade-off note.
- Treating the RICE score as precise math rather than a relative-ranking aid — initiatives within a few points of each other are effectively tied.
