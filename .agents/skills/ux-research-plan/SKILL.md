---
name: "UX Research Plan & Interview Guide"
description: "Designs a discovery-stage UX research plan with objectives, participant screener, and a structured interview/usability guide; use when kicking off generative or evaluative research before design work begins."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "design"
tags: ["ux", "research", "discovery", "interviews", "usability"]
icon: "search"
---

# UX Research Plan & Interview Guide

Use this skill to turn a fuzzy product question into a runnable research plan with crisp objectives, a participant screener, and an unbiased moderator guide.

## Inputs

A research goal or product question, target user segment(s), study type (generative interview, concept test, usability test), timeline, and any prior findings or hypotheses to validate. Optional: number of participants and incentive budget.

## Safety

- Never invent quotes, personas, or findings; only plan, do not fabricate results.
- Strip or pseudonymize any participant PII (names, emails, employer) from artifacts.
- Flag leading or double-barreled questions and rewrite them before handoff.
- Recommend a consent/recording notice; do not assume consent is granted.

## Workflow

1. Clarify the decision the research must inform and convert it into 3-5 measurable objectives and explicit assumptions/hypotheses.
2. Choose the method that fits the question (generative vs. evaluative, moderated vs. unmoderated) and justify it in one line.
3. Define the target segment and write a screener: 5-8 qualifying questions with disqualify logic and a recruit target (typically 5-8 per segment).
4. Draft the moderator guide: warm-up, background, task scenarios or open prompts, and probing follow-ups, ordered from broad to specific. Keep prompts neutral and open-ended.
5. For usability tests, define realistic tasks with success criteria and a think-aloud instruction; specify what you will measure (task completion, time, errors, SUS).
6. Add logistics: session length, tooling, note-taking template, and a consent/recording script.
7. Output a tagging scheme so synthesis maps cleanly back to objectives.

## Summary

Reports the research objectives, chosen method and rationale, the screener, the full moderator/usability guide, measurement plan, and logistics checklist ready to recruit against.
