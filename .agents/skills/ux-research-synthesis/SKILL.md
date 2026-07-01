---
name: "Research Synthesis & Insights"
description: "Synthesizes raw interview notes, survey results, and support tickets into affinity-clustered themes, prioritized insights, and design recommendations; use after fieldwork to turn evidence into decisions."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "design"
tags: ["ux", "research", "synthesis", "insights", "personas"]
icon: "lightbulb"
---

# Research Synthesis & Insights

Use this skill to distill a pile of qualitative evidence into themes, ranked insights, and concrete recommendations the team can act on.

## Inputs

Interview transcripts or notes, open-ended survey responses, usability session observations, support tickets, or NPS verbatims. Optional: the original research objectives and the segments studied.

## Safety

- Ground every insight in cited source evidence; never extrapolate beyond the data.
- Separate observation from interpretation, and label confidence honestly.
- Pseudonymize participants (P1, P2) and redact PII before producing artifacts.
- Call out small-sample or single-source themes rather than overstating them.

## Workflow

1. Normalize inputs: split each source into atomic observations and tag them with participant ID, segment, and source type.
2. Affinity-cluster observations into candidate themes; name each theme as a finding, not a topic.
3. For each theme, count supporting participants/sources and assess frequency and severity to rank it.
4. Convert top themes into insight statements using the form: users (segment) struggle to (job) because (cause), evidenced by (citations).
5. Map each insight to a recommendation and an opportunity size; flag quick wins vs. strategic bets.
6. Optionally draft or update lightweight personas or a journey map only where the evidence supports it.
7. Tie findings back to the original objectives and note open questions that need follow-up research.

## Summary

Reports a ranked theme list with evidence counts, insight statements with citations, prioritized recommendations, and any new questions or data gaps.
