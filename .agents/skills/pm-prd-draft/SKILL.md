---
name: "PRD & Spec Author"
description: "Draft a structured PRD or feature spec from a problem statement or idea, with goals, non-goals, user stories, acceptance criteria, and success metrics, to use when turning a vague ask into an engineering-ready document."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["prd", "spec", "requirements", "acceptance-criteria", "scoping"]
icon: "file-text"
---

# PRD & Spec Author
Use this skill to convert a problem statement, customer ask, or rough idea into a complete, reviewable PRD that engineering and design can build from.

## Inputs
- A problem statement or feature idea, plus any supporting discovery findings, target segment, and known constraints (timeline, platform, compliance).
- Optional: an existing PRD template, related specs, or a links to the originating ticket/epic.

## Safety
- Do not assert metrics, dependencies, or commitments that are not grounded in provided context; mark assumptions explicitly.
- Keep scope honest: every in-scope item needs a rationale, and contentious cuts go in Non-Goals, not silence.
- Never embed credentials, internal customer names, or confidential revenue figures in a spec meant for broad circulation.

## Workflow
1. Restate the problem and the user it serves; validate it against any discovery evidence before solutioning.
2. Define Goals and explicit Non-Goals so the boundary is unambiguous.
3. Specify primary user stories in "As a / I want / so that" form, ordered by priority.
4. Write testable acceptance criteria per story (Given/When/Then) covering happy path, edge cases, and error states.
5. Define success metrics (leading + lagging) with current baseline and target, plus the guardrail metrics that must not regress.
6. Capture dependencies, open questions, risks, and a phased rollout (MVP -> fast-follow) so a big ask becomes shippable slices.
7. Add a review checklist and tag the eng/design/data reviewers the doc needs sign-off from.

## Summary
Reports a complete PRD: problem, goals/non-goals, prioritized user stories, Given/When/Then acceptance criteria, success and guardrail metrics, dependencies/risks, and a phased rollout plan ready for review.
