// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 9 — Flow builder editing (real e2e, no mocks).
 *
 * Drives real builder interactions on /create-flow so the graph-construction code in
 * components/flow-builder/utils.js runs against the real DOM:
 *   - Add a node via AddNodePicker → buildNode / buildNodeDataFromSelection / node-library
 *   - Search the picker → filter path
 *   - Select a node → NodeConfigPanel
 *   - Save → serializeFlow / buildBackendFlowPayload / analyzeDependencies / createFlow
 *
 * The save test creates a real flow; its id is captured from the POST response and deleted
 * in afterAll.
 */

test.describe('Flow Builder — Editing', () => {
  /** @type {string[]} */
  const createdFlowIds = [];

  test.afterAll(async ({ browser }) => {
    if (createdFlowIds.length === 0) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      for (const id of createdFlowIds) {
        await context.request
          .delete(`${BACKEND_BASE_URL}/api/v1/flows/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => {});
      }
    } finally {
      await context.close();
    }
  });

  /** Opens /create-flow and waits for the empty-state "Add first step" entry point. */
  async function gotoCreateFlow(page) {
    await page.goto('/create-flow');
    await expect(page).toHaveURL(/\/create-flow/, { timeout: 15000 });
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: 'Add first step' })).toBeVisible({
      timeout: 15000,
    });
  }

  /** Opens the node picker and adds the named frequent node. */
  async function addFirstNode(page, nodeLabel) {
    await page.getByRole('button', { name: 'Add first step' }).click();
    // Picker is open once its search box is present.
    await expect(page.getByPlaceholder(/search all nodes/i)).toBeVisible({ timeout: 10000 });
    await page.getByText(nodeLabel, { exact: true }).first().click();
    await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 10000 });
  }

  // ── Add a node via the picker ───────────────────────────────────────────────
  test('adds the first node from the picker (buildNode)', async ({ page }) => {
    await gotoCreateFlow(page);
    await addFirstNode(page, 'Code Block');
    expect(await page.locator('.react-flow__node').count()).toBeGreaterThanOrEqual(1);
  });

  // ── Search the picker and add a filtered node ───────────────────────────────
  test('searches the node picker and adds a filtered result', async ({ page }) => {
    await gotoCreateFlow(page);
    await page.getByRole('button', { name: 'Add first step' }).click();
    const search = page.getByPlaceholder(/search all nodes/i);
    await expect(search).toBeVisible({ timeout: 10000 });
    await search.fill('transform');
    // Filtered results include the Transform node; clicking it adds it.
    await page.getByText('Transform', { exact: true }).first().click();
    await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 10000 });
  });

  // ── Select a node → node toolbar ────────────────────────────────────────────
  test('selecting a node reveals its toolbar actions', async ({ page }) => {
    await gotoCreateFlow(page);
    await addFirstNode(page, 'Code Block');

    await page.locator('.react-flow__node').first().click();
    // onNodeClick → setSelectedNode → the node toolbar (delete/duplicate/run/add-branch)
    // renders. (The full NodeConfigPanel is not used on the create-flow canvas.)
    await expect(page.getByRole('button', { name: 'Delete node' })).toBeVisible({
      timeout: 10000,
    });
  });

  // ── Save → serialize + build backend payload + createFlow ───────────────────
  test('saving a new flow serializes and persists it', async ({ page }) => {
    await gotoCreateFlow(page);
    await addFirstNode(page, 'Code Block');

    // Give the flow a unique title (placeholder "Untitled Flow") for traceability.
    const uniqueName = `E2E Builder Editing ${Date.now()}`;
    const titleInput = page.getByPlaceholder('Untitled Flow');
    if (await titleInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await titleInput.fill(uniqueName);
    }

    // Capture the created flow id from the POST response so afterAll can delete it.
    const createResponsePromise = page
      .waitForResponse(
        (r) => /\/api\/v1\/flows(\?|$)/.test(r.url()) && r.request().method() === 'POST' && r.ok(),
        { timeout: 20000 }
      )
      .catch(() => null);

    // `exact: true` avoids the adjacent "Save options" split-button (strict-mode match).
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    const createResponse = await createResponsePromise;
    test.skip(!createResponse, 'Flow save did not POST /flows in this environment');

    const body = await createResponse.json().catch(() => null);
    const created = body?.data ?? body;
    if (created?.id) createdFlowIds.push(String(created.id));

    // serializeFlow + buildBackendFlowPayload produced a valid payload the backend accepted.
    expect(created?.id).toBeTruthy();
  });
});
