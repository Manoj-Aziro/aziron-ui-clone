---
name: playwright-test-authoring
description: Use when writing new Playwright e2e tests for a UI flow
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: codex
---

# Playwright Test Authoring (Codex CLI)

## Overview

Writes new `@playwright/test` end-to-end tests for a UI flow using role/test-id locators, the page-object pattern for reusable navigation, and web-first assertions that auto-retry — instead of brittle CSS selectors and manual `waitForTimeout` polling.

## When to Use

- A new UI flow (signup, checkout, a new page) needs e2e coverage and no test exists yet.
- An existing test is being extended to cover an additional step of a flow.
- Reviewing a draft test that uses CSS/xpath selectors or `waitForTimeout` and needs to be rewritten to Playwright's recommended patterns.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "node",
      "label": "Node.js installed",
      "check": {"kind": "binary", "value": "node"},
      "severity": "block",
      "install": "https://nodejs.org/en/download",
      "docs": "https://nodejs.org/en/docs",
      "setup": [
        {"id": "install-node", "label": "Install Node.js LTS (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "node"]}
      ]
    },
    {
      "id": "playwright-cli",
      "label": "Playwright CLI resolves in the project",
      "check": {"kind": "command", "argv": ["npx", "playwright", "--version"]},
      "severity": "warn",
      "docs": "https://playwright.dev/docs/writing-tests",
      "setup": [
        {"id": "install-playwright", "label": "Install @playwright/test as a dev dependency", "kind": "command", "argv": ["npm", "install", "-D", "@playwright/test"]}
      ]
    }
  ]
}
```

## Workflow

Read source files and run Playwright through Codex's sandboxed shell exec tool; use `apply_patch` to write test and page-object files. `npx playwright test --ui` opens a GUI browser window that the sandbox cannot render or let you interact with — never invoke it here.

1. Read the component or page under test to find real accessible roles, labels, and `data-testid` attributes before writing any locator — do not invent selector strings.
2. Structure the test with `test.describe()` for the flow and one `test()` per scenario:
   ```ts
   import { test, expect } from '@playwright/test';

   test.describe('checkout', () => {
     test('completes purchase with a valid card', async ({ page }) => {
       // ...
     });
   });
   ```
3. Locate elements via `getByRole`/`getByLabel`/`getByTestId`, never CSS classes or DOM structure.
4. For flows reused across tests, extend the existing page-object convention in the repo rather than starting a new one — grep for `pages/`/`page-objects/` first.
5. Assert with web-first assertions (`expect(page).toHaveURL(...)`, `expect(locator).toBeVisible()`) — never `waitForTimeout` followed by a one-shot assertion.
6. Run the test headless via shell exec: `npx playwright test <file> --reporter=list`. Pass `--trace on` so a failure can be diagnosed from the recorded trace afterward (`npx playwright show-trace trace.zip`) instead of needing a live browser window.
7. If the sandbox blocks the actual browser launch (e.g. missing OS deps or no display), report that to the user rather than trying to force it — that's `playwright-environment-setup`'s job to fix, potentially outside the sandbox.

## Common Mistakes

- Invoking `npx playwright test --ui` inside the sandboxed exec tool, where no GUI can be shown or interacted with — it will hang or fail with a display error.
- Guessing locators instead of reading the actual component source for real roles/labels/test-ids.
- Adding `waitForTimeout` to silence a flaky test instead of diagnosing it from a recorded trace.
- Starting a new page-object convention instead of extending the one already used in the repo.
