---
name: "Roadmap & Prioritization"
description: "Prioritize initiatives with a transparent scoring model (RICE/WSJF) and produce a Now/Next/Later roadmap, to use when planning a quarter, fitting in a new ask, or reprioritizing after new information."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["roadmap", "prioritization", "rice", "wsjf", "planning"]
icon: "map"
---

# Roadmap & Prioritization
Use this skill to score competing initiatives with an explicit, defensible model and lay them out as a Now/Next/Later roadmap.

## Inputs
- A list of candidate initiatives/epics with any known reach, impact, effort, value, time-criticality, and strategic-fit signals.
- Optional: chosen framework (RICE or WSJF), capacity per period, fixed commitments, and the quarter's strategic themes.

## Safety
- Make every score's inputs explicit; never produce a ranking whose math the team cannot inspect and challenge.
- Distinguish estimates from data — label guessed effort/impact so they are not mistaken for measured values.
- Do not silently drop existing commitments to fit a new ask; surface the trade-off so the decision is deliberate.

## Workflow
1. Confirm the framework and the scale for each factor (e.g. RICE: reach in users/quarter, impact 0.25-3x, confidence %, effort in person-weeks).
2. Collect or estimate each factor per initiative, flagging low-confidence inputs.
3. Compute scores (RICE = reach x impact x confidence / effort; or WSJF = cost-of-delay / job-size) and rank.
4. Sanity-check the ranking against strategic themes and known dependencies; note where strategy overrides raw score.
5. Fit ranked items to capacity, identifying what makes the cut, what slips, and the trade-off for any new ask.
6. Lay out Now / Next / Later with confidence labels and the leading metric each initiative targets.
7. Record the rationale and assumptions so the roadmap can be defended and revisited when inputs change.

## Summary
Reports a transparent scored ranking, a capacity-fitted Now/Next/Later roadmap, the trade-offs made, and the assumptions/rationale behind each prioritization call.
