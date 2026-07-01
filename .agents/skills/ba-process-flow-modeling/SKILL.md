---
name: "Business Process Flow Modeling"
description: "Model current-state (as-is) and future-state (to-be) business processes as BPMN-style flows with swimlanes, decision points, and gap analysis; use when documenting workflows, identifying bottlenecks, or scoping process automation."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "product"
tags: ["bpmn", "process", "workflow", "gap-analysis"]
icon: "git-branch"
---

# Business Process Flow Modeling

Use this skill to capture an as-is process, design a to-be process, and produce a gap analysis that scopes the work between them.

Derive flows only from confirmed steps; mark inferred or assumed transitions distinctly so reviewers can correct them.

## Inputs

A process name and trigger, the actors/roles involved, the sequence of steps (even if rough), known pain points, and any system touchpoints. Accept a narrative description and structure it into a flow.

## Safety

- Do not present an inferred path as confirmed; annotate uncertain branches as `[NEEDS CONFIRM]`.
- Keep modeling to the named process boundary; note upstream/downstream interfaces without redesigning them.
- Avoid prescribing tooling or vendor choices unless the request asks for them.

## Workflow

1. Define the process boundary: trigger event, end states, and the actors per swimlane.
2. Lay out the as-is flow as ordered tasks with decision gateways, handoffs, and wait/queue states.
3. Render the flow in a portable format (Mermaid `flowchart` with lanes) so it embeds in docs and diffs cleanly.
   ```
   flowchart LR
     A[Trigger] --> B{Decision}
     B -->|Yes| C[Task] --> D[End]
     B -->|No| E[Rework] --> B
   ```
4. Annotate each step with cycle time, owner, and pain points; mark bottlenecks and manual handoffs.
5. Design the to-be flow that removes redundant steps, automates manual handoffs, and clarifies ownership.
6. Produce a gap analysis table: per change, the as-is vs. to-be delta, impacted systems, and the effort/risk note.

## Summary

Report the as-is and to-be diagrams, the gap analysis table, identified bottlenecks, candidate automation points, and any transitions still needing stakeholder confirmation.
