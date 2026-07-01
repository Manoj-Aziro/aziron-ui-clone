---
name: "Responsive Cross-Browser QA"
description: "Verify a screen across breakpoints and browsers with Playwright, capturing layout breaks, overflow, and interaction bugs, and use when QAing responsive behavior before a release or after layout changes."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["playwright", "responsive", "cross-browser", "qa", "frontend"]
icon: "monitor-smartphone"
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
  - id: "playwright-cli"
    label: "Playwright available"
    check:
      kind: "binary"
      value: "playwright"
      version: ">=1.40"
    severity: "warn"
    install: "npm i -D @playwright/test && npx playwright install"
    docs: "https://playwright.dev/docs/intro"
---

# Responsive Cross-Browser QA

Use this skill to verify a screen renders and behaves correctly across breakpoints and browser engines.

## Inputs

A route or running URL, the breakpoints to cover (mobile/tablet/desktop), the browsers (Chromium/Firefox/WebKit), and the key interactions to exercise.

## Safety

- Run against local or staging URLs only; never point automated runs at production with real user data.
- Do not commit large screenshot binaries unless the repo intentionally tracks them.
- Keep test code in the project's existing test directory and config.
- Do not enter real credentials or PII into forms during QA runs.

## Workflow

1. Confirm the target is reachable and identify the breakpoints and browsers to cover.
2. Drive the page across viewports and engines, capturing screenshots at each size.
   ```bash
   npx playwright test --project=chromium --project=firefox --project=webkit
   ```
3. Inspect each viewport for horizontal overflow, clipped text, broken grids, overlapping elements, and unreachable controls.
4. Exercise the key interactions (nav toggles, modals, forms) and confirm they work on touch and pointer.
5. Capture console errors and failed network requests during the run for triage.
6. Reproduce and document any defect with the exact viewport, browser, and steps.

## Summary

Reports a matrix of breakpoint x browser results, attached screenshots of any breaks, reproduction steps for each defect, and a pass/fail verdict per surface.
