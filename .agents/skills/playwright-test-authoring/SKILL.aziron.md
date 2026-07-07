---
name: playwright-test-authoring
description: Use when writing new Playwright e2e tests for a UI flow
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
provider: aziron
---

# Playwright Test Authoring (Aziron)

## Overview

Writes new `@playwright/test` end-to-end tests for a UI flow using role/test-id locators, the page-object pattern for reusable navigation, and web-first assertions that auto-retry — instead of brittle CSS selectors and manual `waitForTimeout` polling. `aziron skill install playwright-test-authoring` already ran the `binary:node` precheck below before this skill was deployed — this document is what to do next.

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

If the `playwright-cli` check warned during install, run `playwright-environment-setup` first — this skill assumes a working Playwright install, it doesn't create one.

## Workflow

1. Structure the test with `test.describe()` for the flow and one `test()` per scenario (happy path, then edge/error cases as separate `test()`s):
   ```ts
   import { test, expect } from '@playwright/test';

   test.describe('checkout', () => {
     test('completes purchase with a valid card', async ({ page }) => {
       // ...
     });
   });
   ```
2. Locate elements the way a user would: prefer `page.getByRole('button', { name: 'Submit' })`, `getByLabel(...)`, or `getByTestId(...)` over CSS classes or DOM structure, which break on unrelated styling refactors.
3. For flows reused across tests (login, navigating to settings), extract a page object instead of copy-pasting the same steps into every test — a selector change then requires editing one page object, not every test that uses it.
4. Assert with web-first assertions (`expect(page).toHaveURL(...)`, `expect(locator).toBeVisible()`), which poll and auto-retry until the condition holds or the test timeout elapses.
5. Never add `waitForTimeout` to "wait for the UI to catch up" — use `waitForResponse()`/`waitForLoadState()` or `expect.poll()` instead, which have a real completion condition.
6. Run the new test in UI mode while iterating: `npx playwright test --ui`. Once stable, run headless as CI will: `npx playwright test <file>`.
7. Once the flow has tests, hand off to `playwright-coverage-gap-analysis-plan` to confirm the new code is actually exercised, not just "has a test file."

## Common Mistakes

- Selecting elements via CSS classes or nth-child structure instead of role/label/test-id locators that track user-visible semantics.
- Adding `waitForTimeout` to silence a flaky test instead of identifying the real condition to wait for.
- Duplicating login/navigation steps in every test file instead of a page object.
- Asserting on a value read once instead of `await expect(locator).toHaveText(...)`, losing Playwright's built-in retry-until-timeout behavior.
