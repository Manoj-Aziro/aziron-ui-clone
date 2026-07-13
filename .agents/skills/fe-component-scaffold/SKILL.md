---
name: "Component Scaffold"
description: "Scaffold a new typed, tested, accessible UI component (or feature module) following repo conventions, and use when starting a fresh component, hook, or feature slice during the build stage."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "frontend"
tags: ["react", "typescript", "scaffold", "components", "testing"]
icon: "component"
prerequisites:
  - id: "node-runtime"
    label: "Node.js 18+ installed"
    check:
      kind: "binary"
      value: "node"
      version: ">=18.0"
    severity: "block"
    install: "Install via nvm: nvm install 18 && nvm use 18"
    docs: "https://nodejs.org/en/download"
  - id: "package-manifest"
    label: "Project package.json present"
    check:
      kind: "file"
      value: "package.json"
    severity: "block"
    install: "Run from the frontend project root that contains package.json"
---

# Component Scaffold

Use this skill to scaffold a new UI component, hook, or feature slice that matches the repo's existing structure, typing, and testing conventions.

## Inputs

The component/feature name, its props and behavior, and the target directory. Read sibling components first to infer the established folder layout, naming, and styling approach.

## Safety

- Match existing conventions (file layout, styling system, state library) rather than introducing a new pattern.
- Do not add dependencies for capabilities the repo already provides.
- Keep the public API minimal and typed; avoid `any` and untyped escape hatches.
- Create files only inside the requested feature scope.

## Workflow

1. Study a representative sibling to learn the conventions.
   ```bash
   git grep -l --name-only "export default" src/components | head
   ```
2. Create the component with explicit prop types, sensible defaults, and a clear display name.
3. Implement loading, empty, and error states where the component fetches or renders async data.
4. Add a colocated unit/render test asserting the key behaviors and accessibility attributes.
   ```bash
   npm test -- --watch=false <component-name>
   ```
5. Add a Storybook story or usage example if the repo uses one.
6. Validate types and lint.
   ```bash
   npx tsc --noEmit && npm run lint
   ```
7. Wire the export into the relevant barrel/index file only if the repo uses barrels.

## Summary

Reports the created files, the prop contract, the states and tests covered, the conventions matched, and the validation results.
