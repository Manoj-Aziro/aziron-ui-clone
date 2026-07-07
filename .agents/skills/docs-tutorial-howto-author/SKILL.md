---
name: "Tutorial & How-To Author"
description: "Writes task-oriented tutorials and how-to guides with verified, runnable steps following the Diátaxis framework. Use when onboarding docs are needed for a feature, when a getting-started guide is missing, or when existing steps are reported as not working."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "docs"
tags: ["tutorial", "howto", "diataxis", "onboarding"]
icon: "book-open"
---

# Tutorial & How-To Author
Use this skill to author task-oriented documentation — learning-focused tutorials and goal-focused how-to guides — where every step is concrete, ordered, and verified to actually work end to end.

## Inputs
- The feature/workflow to document and the reader's goal (what they can do when finished).
- The reader's assumed starting point (prerequisites, prior knowledge, environment).
- Optional: an existing draft to fix, sample data/fixtures, and the docs format and nav location.

## Safety
- Verify commands and code by running them in a scratch directory before publishing; never ship an unrun step.
- Use disposable/sample resources only — never instruct readers to run destructive commands against production or shared state without an explicit warning and confirmation step.
- Keep secrets out of examples; use placeholder env vars and note how to obtain real values.

## Workflow
1. Classify the doc type (Diátaxis): a tutorial teaches by doing toward a guaranteed result; a how-to solves one real problem for someone who already knows the basics. Pick one and keep it pure.
2. State the goal up front, then list exact prerequisites and how to satisfy each (versions, accounts, env vars).
3. Break the path into the smallest ordered steps. Each step = one action, the exact command/code, and the observable result the reader should see (output, screen state).
4. Run the full sequence yourself in a clean scratch dir; capture real output and fix any step that diverges. Note expected timings for long operations.
5. Add a verification step ("confirm it worked by…"), a short troubleshooting section for the top 2–3 likely failures, and clear next-step links.
6. Write in second person, present tense, active voice; front-load the action in each instruction. Keep conceptual asides out of the step list.

## Summary
Reports the finished guide, the type chosen and why, confirmation that the full step sequence was executed successfully, and any prerequisites or troubleshooting cases added.
