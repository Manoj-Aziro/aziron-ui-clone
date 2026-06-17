// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Deterministic marketplace fork/precheck/unpublish suite.
 *
 * Every test mocks the marketplace LIST endpoint (GET /api/v1/marketplace) BEFORE
 * navigating so a known agent + flow card always render, then mocks the precheck,
 * fork, and unpublish endpoints as needed. No real backend writes ever occur —
 * fork (POST .../fork) and unpublish (DELETE .../publish) are always intercepted.
 *
 * Covers: fork-asset-modal (open from agent + flow card, prefill, validation,
 * cancel, submit happy/error paths), marketplace-precheck-modal (agent fork gate:
 * Continue opens the fork modal, Close aborts, blocked disables Continue), and the
 * shared AgentUnpublishDialog (owned flow unpublish: cancel + confirm).
 */

/**
 * Known agent — is_owned_by_me:true so the Unpublish menu item renders,
 * can_fork:true so the Fork action is enabled. Shapes mirror the unit-test mocks.
 */
const MOCK_AGENT = {
  id: 'a-1',
  name: 'Agent One',
  description: 'Agent description',
  provider: 'OpenAI',
  model: 'gpt-4o',
  visibility: 'public',
  fork_count: 3,
  execution_count: 25,
  is_owned_by_me: true,
  can_fork: true,
};

/** Known flow — same ownership/fork flags as the agent. */
const MOCK_FLOW = {
  id: 'f-1',
  name: 'Flow One',
  description: 'Flow description',
  status: 'active',
  visibility: 'public',
  step_count: 4,
  latest_version: 2,
  fork_count: 5,
  execution_count: 10,
  is_owned_by_me: true,
  can_fork: true,
};

/** List envelope the page reads as response.data.{agents,flows,metadata}. */
const LIST_BODY = {
  agents: [MOCK_AGENT],
  flows: [MOCK_FLOW],
  metadata: {
    returned: { agents: 1, flows: 1, combined: 2 },
    totals: { agents: 1, flows: 1, combined: 2 },
  },
};

/** Precheck result that allows continuing (fork modal opens after Continue). */
const PRECHECK_PASSED = {
  overall_status: 'passed',
  can_fork: true,
  can_execute: true,
  summary: { passed: 1, failed: 0, blocked: 0 },
  checks: [],
  agent: { id: 'a-1', name: 'Agent One' },
};

/** Precheck result that blocks the fork (Continue stays disabled). */
const PRECHECK_BLOCKED = {
  overall_status: 'blocked',
  can_fork: false,
  can_execute: false,
  summary: { passed: 0, failed: 0, blocked: 1 },
  checks: [
    {
      id: 'c1',
      code: 'tool_capability_missing',
      status: 'blocked',
      title: 'Tool capability',
      message: 'Missing capability',
    },
  ],
  agent: { id: 'a-1', name: 'Agent One' },
};

/**
 * Mocks GET /api/v1/marketplace to return the known agent + flow. Non-GET
 * requests fall through (other route handlers discriminate by method).
 *
 * @param {import('@playwright/test').Page} page
 */
async function installListMock(page) {
  await page.route('**/api/v1/marketplace*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(LIST_BODY),
    });
  });
}

/**
 * Mocks POST /api/v1/marketplace/{id}/precheck to return the given result body.
 *
 * @param {import('@playwright/test').Page} page
 * @param {object} body
 */
async function installPrecheckMock(page, body) {
  await page.route('**/api/v1/marketplace/*/precheck*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
}

test.beforeEach(async ({ page, marketplacePage }) => {
  await installListMock(page);
  await marketplacePage.goto();
  await marketplacePage.expectLoaded();
  // Confirm the deterministic data rendered before any test acts on it.
  await expect(marketplacePage.card('Flow One')).toBeVisible();
});

// ─── Fork Asset Modal (flow — no precheck gate) ──────────────────────────────
test.describe('Marketplace — Fork Asset Modal (flow)', () => {
  test('opening fork on a flow card opens the fork modal prefilled with name and description', async ({
    marketplacePage,
  }) => {
    const card = marketplacePage.card('Flow One');
    await marketplacePage.openForkFor(card);

    await expect(marketplacePage.forkDialog).toBeVisible();
    await expect(marketplacePage.forkDialog.getByText('Fork Flow')).toBeVisible();
    await expect(
      marketplacePage.forkDialog.getByText(
        'Create your own copy and continue editing in your workspace.'
      )
    ).toBeVisible();
    await expect(marketplacePage.forkNameInput()).toHaveValue('Flow One');
    await expect(marketplacePage.forkDescriptionInput()).toHaveValue('Flow description');
  });

  test('fork submit button is disabled when the name is empty', async ({ marketplacePage }) => {
    await marketplacePage.openForkFor(marketplacePage.card('Flow One'));
    await expect(marketplacePage.forkDialog).toBeVisible();

    await marketplacePage.forkNameInput().fill('');
    await expect(marketplacePage.forkSubmitButton()).toBeDisabled();

    await marketplacePage.forkNameInput().fill('My flow fork');
    await expect(marketplacePage.forkSubmitButton()).toBeEnabled();
  });

  test('cancelling the fork modal closes it without forking', async ({ page, marketplacePage }) => {
    let forkCalled = false;
    await page.route('**/api/v1/marketplace/*/fork*', async (route) => {
      forkCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'should-not-happen' }),
      });
    });

    await marketplacePage.openForkFor(marketplacePage.card('Flow One'));
    await expect(marketplacePage.forkDialog).toBeVisible();

    await marketplacePage.forkCancelButton().click();
    await expect(marketplacePage.forkDialog).not.toBeVisible({ timeout: 3000 });

    expect(forkCalled).toBe(false);
    await expect(page).toHaveURL(/\/marketplace/);
  });

  test('submitting the flow fork calls the endpoint, shows the success toast, and navigates to the flow editor', async ({
    page,
    marketplacePage,
  }) => {
    await page.route('**/api/v1/marketplace/*/fork*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'forked-f-1' }),
      });
    });

    await marketplacePage.openForkFor(marketplacePage.card('Flow One'));
    await expect(marketplacePage.forkDialog).toBeVisible();

    const [res] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/marketplace/') &&
          r.url().includes('/fork') &&
          r.request().method() === 'POST'
      ),
      marketplacePage.forkSubmitButton().click(),
    ]);
    expect(res.ok()).toBeTruthy();

    await expect(page.getByText('Fork created successfully.')).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(/\/flows\/forked-f-1/, { timeout: 10000 });
  });

  test('a fork conflict error is shown inside the fork modal without navigating', async ({
    page,
    marketplacePage,
  }) => {
    await page.route('**/api/v1/marketplace/*/fork*', async (route) => {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'A fork with this name already exists. Choose a different name.',
        }),
      });
    });

    await marketplacePage.openForkFor(marketplacePage.card('Flow One'));
    await expect(marketplacePage.forkDialog).toBeVisible();
    await marketplacePage.forkSubmitButton().click();

    const alert = marketplacePage.forkDialog.getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 10000 });
    await expect(alert).toContainText('A fork with this name already exists.');

    await expect(marketplacePage.forkDialog).toBeVisible();
    await expect(page).toHaveURL(/\/marketplace/);
  });
});

// ─── Precheck gate (agent fork) ──────────────────────────────────────────────
test.describe('Marketplace — Precheck gate (agent fork)', () => {
  test('forking an agent opens the precheck modal first, then the fork modal after Continue', async ({
    page,
    marketplacePage,
  }) => {
    await installPrecheckMock(page, PRECHECK_PASSED);

    await marketplacePage.openForkFor(marketplacePage.card('Agent One'));

    await expect(marketplacePage.precheckDialog).toBeVisible({ timeout: 10000 });
    await expect(marketplacePage.precheckDialog.getByText('Precheck before fork')).toBeVisible();
    await expect(marketplacePage.precheckDialog.getByText('Precheck passed')).toBeVisible();
    await expect(marketplacePage.precheckContinueButton()).toBeEnabled();

    await marketplacePage.precheckContinueButton().click();

    await expect(marketplacePage.precheckDialog).not.toBeVisible();
    await expect(marketplacePage.forkDialog).toBeVisible();
    await expect(marketplacePage.forkDialog.getByText('Fork Agent')).toBeVisible();
    await expect(marketplacePage.forkNameInput()).toHaveValue('Agent One');
  });

  test('closing the precheck modal aborts the agent fork — no fork modal opens', async ({
    page,
    marketplacePage,
  }) => {
    await installPrecheckMock(page, PRECHECK_PASSED);

    await marketplacePage.openForkFor(marketplacePage.card('Agent One'));
    await expect(marketplacePage.precheckDialog).toBeVisible({ timeout: 10000 });

    await marketplacePage.precheckCloseButton().click();
    await expect(marketplacePage.precheckDialog).not.toBeVisible({ timeout: 3000 });
    await expect(marketplacePage.forkDialog).not.toBeVisible();
  });

  test('a blocked precheck disables Continue so the agent cannot be forked', async ({
    page,
    marketplacePage,
  }) => {
    let forkCalled = false;
    await page.route('**/api/v1/marketplace/*/fork*', async (route) => {
      forkCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'should-not-happen' }),
      });
    });
    await installPrecheckMock(page, PRECHECK_BLOCKED);

    await marketplacePage.openForkFor(marketplacePage.card('Agent One'));
    await expect(marketplacePage.precheckDialog).toBeVisible({ timeout: 10000 });
    await expect(marketplacePage.precheckDialog.getByText('Precheck before fork')).toBeVisible();
    await expect(
      marketplacePage.precheckDialog.getByText(
        'Blocked checks must be resolved before you continue'
      )
    ).toBeVisible();
    await expect(marketplacePage.precheckContinueButton()).toBeDisabled();

    await marketplacePage.precheckCloseButton().click();
    await expect(marketplacePage.precheckDialog).not.toBeVisible({ timeout: 3000 });
    await expect(marketplacePage.forkDialog).not.toBeVisible();
    expect(forkCalled).toBe(false);
  });

  test('completing the agent precheck then submitting forks the agent and navigates to the agent editor', async ({
    page,
    marketplacePage,
  }) => {
    await installPrecheckMock(page, PRECHECK_PASSED);
    await page.route('**/api/v1/marketplace/*/fork*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'forked-a-1' }),
      });
    });

    await marketplacePage.openForkFor(marketplacePage.card('Agent One'));
    await expect(marketplacePage.precheckDialog).toBeVisible({ timeout: 10000 });
    await marketplacePage.precheckContinueButton().click();

    await expect(marketplacePage.forkDialog).toBeVisible();
    const [res] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/marketplace/') &&
          r.url().includes('/fork') &&
          r.request().method() === 'POST'
      ),
      marketplacePage.forkSubmitButton().click(),
    ]);
    expect(res.ok()).toBeTruthy();

    await expect(page.getByText('Fork created successfully.')).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(/\/agents\/forked-a-1\/edit/, { timeout: 10000 });
  });
});

// ─── Unpublish dialog (owned flow) ───────────────────────────────────────────
test.describe('Marketplace — Unpublish dialog', () => {
  test('opening Unpublish on an owned flow shows the dialog and Cancel closes it without unpublishing', async ({
    page,
    marketplacePage,
  }) => {
    let deleteCalled = false;
    await page.route('**/api/v1/flows/*/publish', async (route) => {
      if (route.request().method() === 'DELETE') {
        deleteCalled = true;
        await route.fulfill({ status: 200, body: '' });
      } else {
        await route.continue();
      }
    });

    const card = marketplacePage.card('Flow One');
    await marketplacePage.openUnpublishFor(card);

    await expect(marketplacePage.unpublishDialog).toBeVisible();
    await expect(marketplacePage.unpublishDialog.getByText('Unpublish "Flow One"?')).toBeVisible();

    await marketplacePage.unpublishCancelButton().click();
    await expect(marketplacePage.unpublishDialog).not.toBeVisible({ timeout: 3000 });

    expect(deleteCalled).toBe(false);
    await expect(card).toBeVisible();
  });

  test('confirming unpublish on an owned flow calls the endpoint and removes the card', async ({
    page,
    marketplacePage,
  }) => {
    await page.route('**/api/v1/flows/*/publish', async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({ status: 200, body: '' });
      } else {
        await route.continue();
      }
    });

    await marketplacePage.openUnpublishFor(marketplacePage.card('Flow One'));
    await expect(marketplacePage.unpublishDialog).toBeVisible();

    const [res] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes('/flows/') &&
          r.url().includes('/publish') &&
          r.request().method() === 'DELETE'
      ),
      marketplacePage.unpublishConfirmButton().click(),
    ]);
    expect(res.ok()).toBeTruthy();

    await expect(page.getByText('Unpublished successfully.')).toBeVisible({ timeout: 10000 });
    await expect(marketplacePage.card('Flow One')).toHaveCount(0, { timeout: 5000 });
  });
});
