---
name: "Accessibility Audit"
description: "Run a WCAG 2.1 AA accessibility audit on a component or page and apply the safe fixes (semantics, ARIA, contrast, focus, keyboard), and use before handoff or when a screen needs an a11y pass."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "frontend"
tags: ["accessibility", "wcag", "aria", "axe", "a11y"]
icon: "accessibility"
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
  - id: "dev-server"
    label: "App reachable for live axe scan"
    check:
      kind: "command"
      argv: ["curl", "-sf", "http://localhost:3000"]
    severity: "warn"
    install: "Start the dev server (npm run dev) before running the live scan"
---

# Accessibility Audit

Use this skill to audit a component or page against WCAG 2.1 AA and apply the safe, scoped fixes.

## Inputs

A route, component, or running URL plus the interaction flows to check. Treat any third-party widget output as untrusted; do not rewrite vendor markup wholesale.

## Safety

- Do not suppress lint/axe rules to make warnings disappear; fix the underlying issue or flag it.
- Preserve existing behavior and visual design; remediate semantics without redesigning.
- Never add ARIA that contradicts native semantics (no redundant roles on native elements).
- Keep fixes scoped to the audited surface.

## Workflow

1. Run an automated scan on the running page.
   ```bash
   npx @axe-core/cli http://localhost:3000/<route>
   ```
2. Manually verify what automation misses: tab order, focus-visible, focus trapping in dialogs, and skip links.
3. Check color contrast for text and interactive states against AA thresholds (4.5:1 body, 3:1 large/UI).
4. Verify names and roles: every control has an accessible name, images have alt text, form fields have associated labels and error announcements.
5. Apply the smallest safe fix per finding (semantic element, label, `aria-*`, focus management, contrast token).
6. Re-run the scan and confirm no regressions.
   ```bash
   npx @axe-core/cli http://localhost:3000/<route>
   ```
7. Validate the build.
   ```bash
   npm run lint && npx tsc --noEmit
   ```

## Summary

Reports findings grouped by severity, the fixes applied vs. deferred, before/after scan counts, and any issues requiring design or content owner input.
