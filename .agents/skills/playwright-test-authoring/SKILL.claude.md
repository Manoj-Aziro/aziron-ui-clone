---
name: playwright-test-authoring
description: Use when writing new Playwright e2e tests for a UI flow
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: claude
---

# Playwright Test Authoring (Claude Code)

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

Use Read to inspect the actual component/page markup before guessing selectors, Write/Edit to create or modify test and page-object files, and Bash to run Playwright.

1. Read the component or page under test (or its rendered DOM via an existing snapshot/story) to find real accessible roles, labels, and `data-testid` attributes — don't invent selector strings without checking what's actually rendered.
2. Structure the test with `test.describe()` for the flow and one `test()` per scenario:
   ```ts
   import { test, expect } from '@playwright/test';

   test.describe('checkout', () => {
     test('completes purchase with a valid card', async ({ page }) => {
       // ...
     });
   });
   ```
3. Locate elements via `getByRole`/`getByLabel`/`getByTestId`, never CSS classes or DOM structure. If nothing in the codebase exposes a stable role/label/test-id for an element you need, that's a signal to add a `data-testid` to the component (with the user's awareness) rather than reach for a brittle CSS path.
4. For flows reused across tests, write (or extend) a page-object class in the project's existing page-object location (grep for an existing `pages/` or `page-objects/` directory before creating a new convention).
5. Assert with web-first assertions (`expect(page).toHaveURL(...)`, `expect(locator).toBeVisible()`) — never `waitForTimeout` followed by a one-shot assertion.
6. Run the test via Bash: `npx playwright test <file> --reporter=list`. Use `npx playwright test --ui` only when you need interactive debugging in a session where a browser window can actually be observed; in a headless agent session prefer `--trace on` and inspect the trace with `npx playwright show-trace` if a run fails.
7. If a test is flaky on first run, don't paper over it with a longer timeout or `waitForTimeout` — read the failure trace/error to find the real race (e.g. an assertion that ran before an async render finished) and fix that.

## Common Mistakes

- Writing `getByRole`/`getByTestId` selectors from imagination instead of reading the actual component markup first, producing a test that fails immediately with "locator not found."
- Adding `waitForTimeout` to silence a flaky test instead of diagnosing the real race condition via the trace viewer.
- Creating a second, parallel page-object convention instead of extending the one already in the repo — grep first.
- Running `npx playwright test --ui` in a non-interactive agent session where no one can see or interact with the opened browser window.
