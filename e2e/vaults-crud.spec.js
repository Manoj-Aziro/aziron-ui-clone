// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

// Unique prefix per run to avoid collisions across parallel workers
// Backend requires UPPERCASE vault key names
const KEY_PREFIX = `E2E_VAULT_${Date.now()}`;
const CREATE_KEY = `${KEY_PREFIX}_CREATE`;
const EDIT_KEY = `${KEY_PREFIX}_EDIT`;
const DELETE_KEY = `${KEY_PREFIX}_DELETE`;
const TEST_VALUE = 'e2e-test-secret-value';
const UPDATED_VALUE = 'e2e-updated-secret-value';

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} key
 * @param {string} [value]
 */
async function createVaultViaApi(request, token, key, value = TEST_VALUE) {
  const res = await request.post(`${BACKEND_BASE_URL}/api/v1/env-variables`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { key, value, description: '', metadata: {}, category: 'workspace' },
  });
  if (!res.ok()) throw new Error(`Vault API create failed ${res.status()}: ${await res.text()}`);
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} key
 */
async function deleteVaultViaApi(request, token, key) {
  await request
    .delete(`${BACKEND_BASE_URL}/api/v1/env-variables/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .catch(() => {});
}

// ─── Create ────────────────────────────────────────────────────────────────

test.describe('Vaults — Create via dialog', () => {
  test.afterAll(async ({ browser }) => {
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) await deleteVaultViaApi(context.request, token, CREATE_KEY);
    await context.close();
  });

  test('submitting the Add Secret dialog adds the new key to the table', async ({
    vaultsPage,
    page,
    request,
  }) => {
    await vaultsPage.goto();
    await vaultsPage.expectLoaded();

    await vaultsPage.openAddSecretDialog();

    await page.locator('#vault-key-name').fill(CREATE_KEY);
    await page.locator('#vault-value').fill(TEST_VALUE);
    // Category defaults to 'workspace' — no change needed

    // Intercept the POST request before clicking submit
    const createRequest = page.waitForResponse(
      (res) => res.url().includes('/api/v1/env-variables') && res.request().method() === 'POST',
      { timeout: 15000 }
    );

    await page.getByRole('button', { name: /Add to Vault|Add Secret/i }).click();

    // Verify the API accepted the creation
    const createRes = await createRequest;
    expect(createRes.status()).toBeLessThan(400);

    // Dialog closes on success
    await expect(vaultsPage.createDialog).not.toBeVisible({ timeout: 10000 });

    // VaultTable uses TanStack Virtual (off-screen rows are removed from the DOM) and the
    // app uses optimistic cache updates rather than a GET refetch after creation. Verify
    // persistence via a direct API call instead of DOM visibility.
    const token = readAuthToken();
    const listRes = await request.get(`${BACKEND_BASE_URL}/api/v1/env-variables`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.status()).toBeLessThan(400);
    expect(await listRes.text()).toContain(CREATE_KEY);
  });
});

// ─── Edit ──────────────────────────────────────────────────────────────────

test.describe('Vaults — Edit via row action', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {boolean} */
  let apiSetupDone = false;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) {
      await createVaultViaApi(context.request, token, EDIT_KEY).then(
        () => { apiSetupDone = true; },
        () => {}
      );
    }
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) await deleteVaultViaApi(context.request, token, EDIT_KEY);
    await context.close();
  });

  test('Actions → Edit opens pre-filled dialog with key name disabled', async ({
    vaultsPage,
    page,
  }) => {
    if (!apiSetupDone) test.skip();

    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    await expect(page.getByText(EDIT_KEY, { exact: true })).toBeVisible({ timeout: 15000 });

    const row = page.locator('tr').filter({ hasText: EDIT_KEY });
    await row.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('button', { name: /^edit$/i }).click();

    await expect(vaultsPage.createDialog).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#vault-key-name')).toBeDisabled();
    await expect(page.locator('#vault-key-name')).toHaveValue(EDIT_KEY);
  });

  test('updating the value closes dialog on success', async ({ vaultsPage, page }) => {
    if (!apiSetupDone) test.skip();

    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    await expect(page.getByText(EDIT_KEY, { exact: true })).toBeVisible({ timeout: 15000 });

    const row = page.locator('tr').filter({ hasText: EDIT_KEY });
    await row.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('button', { name: /^edit$/i }).click();

    await expect(vaultsPage.createDialog).toBeVisible({ timeout: 5000 });
    await page.locator('#vault-value').fill(UPDATED_VALUE);

    const updateRequest = page.waitForResponse(
      (res) => res.url().includes('/api/v1/env-variables') && res.request().method() === 'PUT',
      { timeout: 15000 }
    );

    await page.getByRole('button', { name: /update vault/i }).click();

    await expect(vaultsPage.createDialog).not.toBeVisible({ timeout: 10000 });

    const updateRes = await updateRequest;
    expect(updateRes.status()).toBeLessThan(400);
  });
});

// ─── Delete ────────────────────────────────────────────────────────────────

test.describe('Vaults — Delete via row action', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {boolean} */
  let apiSetupDone = false;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) {
      await createVaultViaApi(context.request, token, DELETE_KEY).then(
        () => { apiSetupDone = true; },
        () => {}
      );
    }
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    // afterAll cleanup is a no-op for DELETE_KEY because the delete test removes it.
    // If tests failed midway, the beforeAll apiSetupDone might be false, but
    // the key may still exist. Attempt cleanup unconditionally.
    const context = await browser.newContext();
    const token = readAuthToken();
    if (token) await deleteVaultViaApi(context.request, token, DELETE_KEY);
    await context.close();
  });

  test('cancelling the confirm dialog keeps the row visible', async ({ vaultsPage, page }) => {
    if (!apiSetupDone) test.skip();

    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    await expect(page.getByText(DELETE_KEY, { exact: true })).toBeVisible({ timeout: 15000 });

    const row = page.locator('tr').filter({ hasText: DELETE_KEY });
    await row.getByRole('button', { name: 'Actions' }).click();
    // The popover's Delete button — click the first one (before the confirm dialog opens)
    await page.getByRole('button', { name: /^delete$/i }).first().click();

    // Confirm dialog opens
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
    await page.getByRole('dialog').getByRole('button', { name: /^cancel$/i }).click();

    // Row is still present
    await expect(page.getByText(DELETE_KEY, { exact: true })).toBeVisible({ timeout: 5000 });
  });

  test('confirming delete removes the row from the table', async ({ vaultsPage, page }) => {
    if (!apiSetupDone) test.skip();

    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    await expect(page.getByText(DELETE_KEY, { exact: true })).toBeVisible({ timeout: 15000 });

    const row = page.locator('tr').filter({ hasText: DELETE_KEY });
    await row.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('button', { name: /^delete$/i }).first().click();

    // Confirm dialog opens
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
    // Click Delete inside the confirm dialog (scoped to avoid matching the popover button)
    await page.getByRole('dialog').getByRole('button', { name: /^delete$/i }).click();

    // Row is removed
    await expect(page.getByText(DELETE_KEY, { exact: true })).not.toBeVisible({ timeout: 10000 });
  });
});
