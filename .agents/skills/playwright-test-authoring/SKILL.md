---
name: playwright-test-authoring
description: Use when writing new Playwright e2e tests for a UI flow
category: qa-automation-playwright
kit: qa-automation-playwright
role: QA Automation Engineer (Playwright)
---

# Playwright Test Authoring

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

Both checks match `playwright-environment-setup`'s: `node` blocks, and the Playwright CLI check only warns since a project without it yet should run that skill first, not fail this one outright.

## Workflow

1. Structure the test with `test.describe()` for the flow and one `test()` per scenario (happy path, then edge/error cases as separate `test()`s, not `if` branches inside one test):
   ```ts
   import { test, expect } from '@playwright/test';

   test.describe('checkout', () => {
     test('completes purchase with a valid card', async ({ page }) => {
       // ...
     });
   });
   ```
2. Locate elements the way a user would, not by implementation detail: prefer `page.getByRole('button', { name: 'Submit' })`, `getByLabel(...)`, or `getByTestId(...)` over CSS classes or DOM structure (`.btn-primary > div:nth-child(2)`), which break on unrelated styling refactors. Reserve `getByTestId` for elements with no meaningful role or label (e.g. a decorative container).
3. For flows reused across multiple tests (login, navigating to a settings page), extract a page object — a plain class wrapping the locators and actions for one page/component — instead of copy-pasting the same steps into every test:
   ```ts
   export class LoginPage {
     constructor(private page: Page) {}
     async loginAs(user: string, pass: string) {
       await this.page.getByLabel('Username').fill(user);
       await this.page.getByLabel('Password').fill(pass);
       await this.page.getByRole('button', { name: 'Log in' }).click();
     }
   }
   ```
   A selector change then requires editing one page object, not every test that logs in.
4. Assert with Playwright's web-first assertions, which poll and auto-retry until the condition holds or the test timeout elapses — never assert on a value read once, immediately after an action:
   ```ts
   await expect(page).toHaveURL(/\/dashboard$/);
   await expect(page.getByText('Welcome back')).toBeVisible();
   ```
5. Never add `await page.waitForTimeout(2000)` to "wait for the UI to catch up." If a locator-based assertion isn't enough (e.g. waiting on a network response), use `page.waitForResponse()`/`waitForLoadState()` or an explicit `expect.poll()` — both have real completion conditions instead of a guessed delay.
6. Run the new test in UI mode while iterating for fast feedback and time-travel debugging: `npx playwright test --ui`. Once stable, run headless as CI will: `npx playwright test <file>`.

## Common Mistakes

- Selecting elements via CSS classes or nth-child structure that change whenever the UI is restyled, instead of role/label/test-id locators that track user-visible semantics.
- Adding `waitForTimeout` to silence a flaky test instead of identifying the actual condition to wait for — this hides a real race condition and still fails intermittently under load, just less often.
- Duplicating the same login/navigation steps in every test file instead of a page object, so one selector change requires editing dozens of tests.
- Asserting with a plain `if`/`console.log` check on a value read once (`const text = await locator.textContent(); expect(text).toBe(...)`) instead of `await expect(locator).toHaveText(...)`, losing Playwright's built-in retry-until-timeout behavior.
