// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

const HUB_NAME_PREFIX = `E2E KHub ${Date.now()}`;
const CREATE_HUB_NAME = `${HUB_NAME_PREFIX} Create`;
const DELETE_HUB_NAME = `${HUB_NAME_PREFIX} Delete`;
const EDIT_HUB_NAME = `${HUB_NAME_PREFIX} Edit`;
const HUB_DESCRIPTION = 'E2E test knowledge hub description for automated testing.';

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} name
 * @returns {Promise<{ id: string, collection: string }>}
 */
async function createHubViaApi(request, token, name) {
  const collection = `e2e_${name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '')}_${Date.now()}`;
  const res = await request.post(`${BACKEND_BASE_URL}/api/v1/vectordb`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { name, description: HUB_DESCRIPTION, provider: 'qdrant', collection },
  });
  if (!res.ok()) throw new Error(`KHub API create failed ${res.status()}: ${await res.text()}`);
  const body = await res.json();
  return { id: body.data?.id ?? body.id, collection };
}

/**
 * Uploads a minimal seed file so the hub has at least one collection entry.
 * Prevents FilesListTable from auto-redirecting to the upload tab when Edit is clicked
 * on a hub with no files (production behavior: empty hub → redirect to upload tab).
 *
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {{ id: string, collection: string }} hub
 */
async function seedHubWithFile(request, token, { id, collection }) {
  await request.post(`${BACKEND_BASE_URL}/api/v1/vectordb/${id}/upload/multiple`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      collection_name: collection,
      embedding_provider: 'openai',
      embedding_model: 'text-embedding-3-small',
      chunk_size: '10000',
      chunk_overlap: '1000',
      files: {
        name: 'seed.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('E2E seed content for knowledge hub pre-fill test.'),
      },
    },
  });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} id
 */
async function deleteHubViaApi(request, token, id) {
  await request
    .delete(`${BACKEND_BASE_URL}/api/v1/vectordb/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .catch(() => {});
}

// ─── Create (full dialog flow) ─────────────────────────────────────────────

test.describe('Knowledge Hub — Create submission', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */
  let createdHubId = null;

  test.afterAll(async ({ browser }) => {
    if (!createdHubId) return;
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) await deleteHubViaApi(context.request, token, createdHubId);
    await context.close();
  });

  test('completing upload + form creates a hub and shows it in the resources table', async ({
    knowledgeHubPage,
    page,
  }) => {
    // Full flow: navigate + open dialog + file upload + form fill + POST response + DOM update.
    // Each step has its own sub-timeout; the sum well exceeds the 30s default test timeout.
    test.setTimeout(90000);
    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();
    await knowledgeHubPage.openCreateDialog();

    // Perform file upload and navigate to form tab
    await knowledgeHubPage.navigateToFormTab();

    // Fill required form fields (both name and description need ≥ 5 chars)
    await page.getByTestId('khub-form-name').fill(CREATE_HUB_NAME);
    await page.getByTestId('khub-form-description').fill(HUB_DESCRIPTION);

    // Capture POST /api/v1/vectordb to get the created hub ID for cleanup
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/vectordb') &&
        response.request().method() === 'POST' &&
        !response.url().includes('/upload'),
      { timeout: 30000 }
    );

    await page.getByTestId('khub-form-submit').click();

    // Try to capture hub ID for afterAll cleanup
    try {
      const res = await responsePromise;
      const body = await res.json().catch(() => ({}));
      createdHubId = body.data?.id ?? body.id ?? null;
    } catch {
      // cleanup will be best-effort
    }

    // Dialog closes on success
    await expect(knowledgeHubPage.createDialog).not.toBeVisible({ timeout: 20000 });

    // Resources table appears and shows the new hub
    await expect(page.getByTestId('khub-resources-table')).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId('khub-resources-table').getByText(CREATE_HUB_NAME)
    ).toBeVisible({ timeout: 10000 });
  });
});

// ─── Delete ────────────────────────────────────────────────────────────────

test.describe('Knowledge Hub — Delete via row action', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */
  let hubId = null;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) {
      const hub = await createHubViaApi(context.request, token, DELETE_HUB_NAME).catch(() => null);
      hubId = hub?.id ?? null;
    }
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    if (!hubId) return;
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) await deleteHubViaApi(context.request, token, hubId);
    await context.close();
  });

  test('cancelling delete dialog keeps the hub row visible', async ({
    knowledgeHubPage,
    page,
  }) => {
    if (!hubId) test.skip();

    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();

    // Wait for resources table with the created hub
    await expect(page.getByTestId('khub-resources-table')).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId('khub-resources-table').getByText(DELETE_HUB_NAME)
    ).toBeVisible({ timeout: 10000 });

    // Open Actions menu for this hub row
    const table = page.getByTestId('khub-resources-table');
    const row = table.locator('tr').filter({ hasText: DELETE_HUB_NAME });
    await row.getByRole('button', { name: 'Actions' }).click();

    // Click Delete in the popover
    await page.getByRole('button', { name: /^delete$/i }).first().click();

    // Confirm dialog opens
    await expect(page.getByRole('dialog').filter({ hasText: /delete knowledge hub/i })).toBeVisible(
      { timeout: 5000 }
    );

    // Cancel — hub should remain
    await page.getByRole('dialog').getByRole('button', { name: /^cancel$/i }).click();

    await expect(
      page.getByTestId('khub-resources-table').getByText(DELETE_HUB_NAME)
    ).toBeVisible({ timeout: 5000 });
  });

  test('confirming delete removes the hub row from the table', async ({
    knowledgeHubPage,
    page,
  }) => {
    if (!hubId) test.skip();

    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();

    await expect(page.getByTestId('khub-resources-table')).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId('khub-resources-table').getByText(DELETE_HUB_NAME)
    ).toBeVisible({ timeout: 10000 });

    const table = page.getByTestId('khub-resources-table');
    const row = table.locator('tr').filter({ hasText: DELETE_HUB_NAME });
    await row.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('button', { name: /^delete$/i }).first().click();

    await expect(page.getByRole('dialog').filter({ hasText: /delete knowledge hub/i })).toBeVisible(
      { timeout: 5000 }
    );
    // Confirm delete — scoped to dialog to avoid matching the popover button
    await page
      .getByRole('dialog')
      .filter({ hasText: /delete knowledge hub/i })
      .getByRole('button', { name: /^delete$/i })
      .click();

    // Row disappears after query invalidation
    await expect(
      page.getByTestId('khub-resources-table').getByText(DELETE_HUB_NAME)
    ).not.toBeVisible({ timeout: 15000 });

    hubId = null; // mark as cleaned up so afterAll skip
  });
});

// ─── Edit (dialog pre-fill) ────────────────────────────────────────────────

test.describe('Knowledge Hub — Edit dialog pre-fill', () => {
  /** @type {string | null} */
  let hubId = null;
  /** @type {boolean} */
  let seeded = false;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) {
      const hub = await createHubViaApi(context.request, token, EDIT_HUB_NAME).catch(() => null);
      hubId = hub?.id ?? null;
      if (hub) {
        await seedHubWithFile(context.request, token, hub)
          .then(() => { seeded = true; })
          .catch(() => {});
      }
    }
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    if (!hubId) return;
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) await deleteHubViaApi(context.request, token, hubId);
    await context.close();
  });

  test('Actions → Edit opens the form dialog pre-filled with the hub name', async ({
    knowledgeHubPage,
    page,
  }) => {
    if (!hubId || !seeded) test.skip();

    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();

    await expect(page.getByTestId('khub-resources-table')).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId('khub-resources-table').getByText(EDIT_HUB_NAME)
    ).toBeVisible({ timeout: 10000 });

    const table = page.getByTestId('khub-resources-table');
    const row = table.locator('tr').filter({ hasText: EDIT_HUB_NAME });
    await row.getByRole('button', { name: 'Actions' }).click();

    // Click the Edit button exactly as the delete tests click Delete — unscoped getByRole,
    // wait for it to appear in the DOM first, then click. This mirrors the pattern used
    // by the passing delete tests in this same file.
    await expect(page.getByRole('button', { name: /^edit$/i })).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /^edit$/i }).click();

    // EditableInput (id="k-h-edit-input") only renders in EDIT mode — confirms dialog opened correctly.
    await expect(page.locator('#k-h-edit-input')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#k-h-edit-input')).toHaveValue(EDIT_HUB_NAME);
  });
});
