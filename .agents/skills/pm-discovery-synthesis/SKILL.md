---
name: "Discovery Research Synthesis"
description: "Synthesize raw discovery inputs (interview notes, support tickets, survey exports, sales calls) into ranked themes, jobs-to-be-done, and prioritized opportunities to use when closing out a discovery cycle or deciding what to build next."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["discovery", "research", "synthesis", "jtbd", "voice-of-customer"]
icon: "lightbulb"
---

# Discovery Research Synthesis
Use this skill to turn a pile of raw discovery inputs into a defensible, prioritized opportunity map a team can act on.

## Inputs
- Interview transcripts or notes, support/CS tickets, survey CSV/JSON exports, sales-call recaps, NPS verbatims, or analytics annotations.
- Optional: the product area, target segment, and the decision this research must inform.

## Safety
- Strip or mask PII (names, emails, account IDs) before quoting verbatims in any shared artifact.
- Never invent quotes, frequencies, or sample sizes; every theme must trace to source evidence.
- Flag low-confidence findings (small n, single channel) explicitly rather than presenting them as consensus.

## Workflow
1. Inventory every source: count items, note channel, segment, and recency so weighting is honest.
2. Tag each datum with an open code (pain, request, workaround, delight, objection); collapse codes into themes once saturation appears.
3. Reframe each theme as a Job-To-Be-Done ("When [situation], I want to [motivation], so I can [outcome]").
4. Score themes on frequency (how many distinct customers/segments) x impact (severity/revenue) x reach; rank into a top-list.
5. Extract 2-3 anonymized supporting quotes per top theme and note dissenting/contradicting signals.
6. Translate the top themes into candidate opportunities with a one-line hypothesis and the metric each would move.
7. List open questions and the cheapest next research step to resolve each.

## Summary
Reports a ranked theme table (frequency/impact/reach), JTBD statements, anonymized evidence, candidate opportunities tied to metrics, and the unanswered questions worth another discovery loop.
