---
name: playwright-test-authoring
description: Use when writing new Playwright e2e tests for a UI flow
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: copilot
---

# Playwright Test Authoring (GitHub Copilot)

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

Write test and page-object files in the editor; run commands through the VS Code integrated terminal ("Run in Terminal"). If the workspace has the Playwright Test extension installed, its Testing sidebar and "Pick locator" tool are the fastest way to find real roles/labels — prefer it over guessing selectors.

1. Open the component/page under test in the editor to find real accessible roles, labels, and `data-testid` attributes before writing any locator.
2. Structure the test with `test.describe()` for the flow and one `test()` per scenario:
   ```ts
   import { test, expect } from '@playwright/test';

   test.describe('checkout', () => {
     test('completes purchase with a valid card', async ({ page }) => {
       // ...
     });
   });
   ```
3. Locate elements via `getByRole`/`getByLabel`/`getByTestId`, never CSS classes or DOM structure — use the extension's "Pick locator" against a running dev server if the accessible name/role isn't obvious from the source.
4. For flows reused across tests, extend the existing page-object convention in the repo (check for a `pages/`/`page-objects/` directory) rather than starting a new one.
5. Assert with web-first assertions (`expect(page).toHaveURL(...)`, `expect(locator).toBeVisible()`) — never `waitForTimeout` followed by a one-shot assertion.
6. Run the test in the terminal: `npx playwright test <file> --reporter=list`, or use the Testing sidebar's run/debug buttons if the extension is installed — its debug mode steps through actions similarly to `--ui` mode without needing to hand-manage a separate browser window.
7. If a test is flaky, open the trace (`npx playwright show-trace trace.zip`, or the extension's trace viewer) to find the real race condition rather than adding a longer wait.

## Common Mistakes

- Guessing `getByRole`/`getByTestId` selectors instead of confirming them against the rendered component (via the extension's picker or the browser's own accessibility tree).
- Adding `waitForTimeout` to silence a flaky test instead of diagnosing the real race via the trace viewer.
- Starting a new page-object convention instead of extending the one already used in the workspace.
- Running `npx playwright test --ui` from the integrated terminal expecting it to work like a normal CLI command — it opens a GUI window, which behaves inconsistently in a remote/containerized dev environment; prefer the Testing sidebar or `--reporter=list` there.
