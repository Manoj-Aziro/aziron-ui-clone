---
name: "Visual Regression Guard"
description: "Set up or run visual regression snapshots to catch unintended UI changes across components and pages, and use when refactoring shared UI, bumping a design system version, or guarding a release against visual drift."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["visual-regression", "snapshot", "storybook", "playwright", "ci"]
icon: "image"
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
    label: "Playwright available for snapshots"
    check:
      kind: "binary"
      value: "playwright"
      version: ">=1.40"
    severity: "warn"
    install: "npm i -D @playwright/test && npx playwright install"
    docs: "https://playwright.dev/docs/test-snapshots"
---

# Visual Regression Guard

Use this skill to catch unintended visual changes by comparing rendered UI against approved baseline snapshots.

## Inputs

The components/pages or Storybook stories to cover, the viewports, and the existing baseline location (or none, to establish one).

## Safety

- Do not blindly update baselines to make a failing run pass; confirm each diff is intentional first.
- Mask or disable non-deterministic content (timestamps, animations, random data) so diffs reflect real changes.
- Keep baseline images in the repo's designated snapshot directory and out of unrelated PRs.
- Run against local/staging only, never production user data.

## Workflow

1. Identify the surfaces to snapshot and stabilize them (freeze animations, fix dates, seed deterministic data).
2. Establish or refresh baselines when none exist or the change is intentional.
   ```bash
   npx playwright test --update-snapshots
   ```
3. Run the comparison against the committed baselines.
   ```bash
   npx playwright test
   ```
4. For each diff, inspect the side-by-side and classify it as intended or a regression.
5. Fix regressions in code; for intended changes, update only the affected baselines and note why.
6. Wire the check into CI if not already present, scoped to the relevant projects.

## Summary

Reports the surfaces covered, the diffs found, which were intentional vs. regressions, baselines updated with justification, and whether the suite passes.
