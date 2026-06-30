---
name: "Mobile Feature Scaffold"
description: "Scaffold a new mobile feature module (screen, navigation, state, and tests) in a React Native, Flutter, iOS, or Android codebase following the repo's existing architecture; use when starting a new screen or feature during development."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "mobile"
tags: ["react-native", "flutter", "ios", "android", "scaffold"]
icon: "layout-template"
prerequisites:
  - id: "node-runtime"
    label: "Node.js runtime (React Native / Expo projects)"
    check:
      kind: "binary"
      value: "node"
      version: ">=18"
    targets: ["claude", "codex", "copilot", "aziron"]
    severity: "warn"
    install: "Install Node 18+ via nvm or https://nodejs.org"
    docs: "https://nodejs.org"
  - id: "package-manifest"
    label: "Project manifest present (package.json or pubspec.yaml)"
    check:
      kind: "file"
      value: "package.json"
    severity: "warn"
    install: "Run from the mobile project root that contains package.json or pubspec.yaml"
---

# Mobile Feature Scaffold

Use this skill to scaffold a new mobile feature module — screen, navigation entry, state slice, and a smoke test — consistent with the repo's existing architecture and conventions.

## Inputs

Accept a feature name, target platform(s) (React Native, Flutter, native iOS/Android), an optional design reference (Figma link or screenshot), and any data dependencies (API endpoint, store slice).

## Safety

- Detect the existing stack and patterns before writing; never introduce a new navigation, state, or styling library when one already exists.
- Do not modify shared base components, build config, or CI without explicit approval; keep new files inside the feature folder.
- Never hardcode secrets, API keys, or tokens — read them from the project's existing env/config mechanism.
- Scope changes to the new feature; do not refactor unrelated screens.

## Workflow

1. Inspect the repo to identify framework, navigator (React Navigation, GoRouter, Storyboard/Compose), state tool (Redux/Zustand/Riverpod/MVVM), and the folder convention for features.
2. Create the feature folder mirroring an existing sibling feature: screen/view, view-model or hook, types/models, and a styles/theme file using existing tokens.
3. Register the route in the central navigator and add typed route params; wire any deep-link entry if the project uses them.
4. Add a state slice or hook that fetches required data through the existing API/service layer, with loading, error, and empty states.
5. Add a smoke/render test (`jest`/`@testing-library/react-native`, `flutter test`, or `XCTest`/Espresso) covering mount and the primary interaction.
6. Run the project's lint, type-check, and test scripts (e.g. `npm run lint`, `npm test`, `flutter analyze`); fix issues introduced by the new code.

## Summary

Reports the files created, the route/state wiring added, which existing patterns were matched, and the lint/type/test results for the new module.
