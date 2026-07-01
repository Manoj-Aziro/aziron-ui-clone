---
name: "Information Architecture & User Flows"
description: "Defines the information architecture, navigation model, and end-to-end user flows for a product or feature; use during the structure/definition stage before any visual design or wireframing."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "design"
tags: ["ux", "ia", "user-flows", "navigation", "sitemap"]
icon: "git-branch"
---

# Information Architecture & User Flows

Use this skill to organize content and tasks into a coherent IA, a navigation model, and step-by-step user flows that cover happy paths and edge cases.

## Inputs

A feature or product scope, the set of jobs-to-be-done or user tasks, known content/entity types, target user segments, and any existing sitemap or nav. Optional: card-sort results or analytics on current navigation.

## Safety

- Do not silently drop existing destinations; list anything moved, merged, or removed.
- Keep flows realistic — include error, empty, and permission-denied states, not just the happy path.
- Respect platform conventions (web vs. mobile nav) rather than inventing novel patterns without reason.
- Validate IA labels against user language from research, not internal jargon.

## Workflow

1. Inventory all content types, entities, and tasks in scope and group them by the user's mental model.
2. Propose a sitemap/hierarchy and a navigation model (primary, secondary, utility), noting depth and labeling rationale.
3. Recommend a validation method (open/closed card sort, tree test) and the success metric for it.
4. Map the primary user flows step by step from entry point to completion, marking decision points and system responses.
5. Add alternate and unhappy paths: errors, validation, empty states, loading, and permission gates.
6. Render flows as a Mermaid flowchart and the IA as an indented sitemap for quick review.
7. Note cross-flow dependencies, deep-link entry points, and any state that must persist between steps.

## Summary

Reports the proposed sitemap, navigation model with labeling rationale, annotated user flows (happy and edge paths) as diagrams, and a recommended IA validation method.
