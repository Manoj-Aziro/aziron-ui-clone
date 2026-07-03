---
name: "Wireframe & Prototype Spec"
description: "Produces a screen-by-screen wireframe and interactive-prototype specification with layout, states, and interaction notes; use during the ideation/design stage to define low- or mid-fidelity screens before high-fi visuals."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "design"
tags: ["ux", "wireframe", "prototype", "figma", "ideation"]
icon: "layout"
prerequisites:
  - id: "figma-access"
    label: "Figma access token (for pushing frames)"
    check:
      kind: "env"
      value: "FIGMA_ACCESS_TOKEN"
    targets: ["claude", "aziron"]
    severity: "warn"
    install: "Generate a personal access token in Figma > Settings > Account"
    docs: "https://www.figma.com/developers/api#access-tokens"
---

# Wireframe & Prototype Spec

Use this skill to translate flows and requirements into a screen-by-screen wireframe spec with layout regions, component choices, and prototype interactions.

## Inputs

The target user flow(s), feature requirements or acceptance criteria, the device/breakpoint targets, and the design system or component library to draw from. Optional: a Figma file URL to build into.

## Safety

- Reuse existing design-system components and tokens before proposing new ones; flag any net-new pattern.
- Do not write to a Figma file without explicit confirmation of the target file and frame.
- Specify every meaningful state (loading, empty, error, success, disabled) rather than the default only.
- Keep fidelity appropriate to the stage; do not over-specify visuals during structural wireframing.

## Workflow

1. List every screen the flow requires, including modals, sheets, and intermediate states.
2. For each screen, define layout regions (header, content, nav, actions) and the primary content hierarchy.
3. Choose components from the design system per region and note any required variant or new component.
4. Enumerate states per screen: default, loading, empty, error, success, and permission/edge cases.
5. Specify interactions and transitions between screens: triggers, navigation, validation, and animation intent.
6. Define responsive behavior across the target breakpoints (reflow, stacking, hide/show).
7. If a Figma file is provided and confirmed, build frames using design-system components and tokens; otherwise output a build-ready textual spec.

## Summary

Reports the screen inventory, per-screen layout and component spec, complete state coverage, interaction/transition notes, responsive rules, and any new components that need design.
