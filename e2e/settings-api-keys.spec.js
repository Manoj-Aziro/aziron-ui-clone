// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

// Note: API key creation requires real provider key validation against a live provider
// endpoint (OpenAI, Anthropic, etc.), so the "Create API Key" submit button is always
// disabled in the test environment without valid credentials. Tests here cover:
//  - Tab structure and navigation
//  - Create form field accessibility
//  - Cancel flow
//  - Actions → View (adaptive: runs only when existing API keys are present)

test.describe('Settings — API Keys — Table', () => {
  test.beforeEach(async ({ settingsPage }) => {
    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();
  });

  test('API Keys tab loads with search bar and Create button', async ({ settingsPage, page }) => {
    await settingsPage.goToTab('apiKeys');

    // Search input is always visible
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 10000 });

    // Create API Key button is always visible when not in create/edit mode
    await expect(page.getByRole('button', { name: /create api key/i })).toBeVisible({
      timeout: 10000,
    });
  });

  test('clicking Create API Key opens the creation form', async ({ settingsPage, page }) => {
    await settingsPage.goToTab('apiKeys');

    await page.getByRole('button', { name: /create api key/i }).click();

    // URL updates to /create
    await expect(page).toHaveURL(/\/settings\/api-keys\/create/);

    // Form heading visible
    await expect(page.getByText(/create api key/i).first()).toBeVisible({ timeout: 10000 });
  });

  test('create form shows all required field inputs', async ({ page }) => {
    // Navigate directly to create route
    await page.goto('/settings/api-keys/create');
    await expect(page).toHaveURL(/\/settings\/api-keys\/create/);

    // API Key Name input
    await expect(page.locator('#api-key-name')).toBeVisible({ timeout: 10000 });

    // Description textarea
    await expect(page.locator('#api-key-description')).toBeVisible({ timeout: 10000 });

    // Provider select trigger
    await expect(page.locator('#ai-provider')).toBeVisible({ timeout: 10000 });

    // Provider API Key input
    await expect(page.locator('#provider-api-key')).toBeVisible({ timeout: 10000 });
  });

  test('Create API Key submit button is disabled until key is validated', async ({ page }) => {
    await page.goto('/settings/api-keys/create');

    // Submit is disabled by default (requires provider key validation first)
    const submitBtn = page.getByRole('button', { name: /^create api key$/i }).last();
    await expect(submitBtn).toBeDisabled({ timeout: 10000 });
  });

  test('Cancel button returns to the API keys table', async ({ page }) => {
    await page.goto('/settings/api-keys/create');
    await expect(page.locator('#api-key-name')).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: /^cancel$/i }).click();

    // Returns to the table view (URL drops /create)
    await expect(page).toHaveURL(/\/settings\/api-keys/);
    await expect(page.locator('#api-key-name')).not.toBeVisible({ timeout: 5000 });

    // Search bar and Create button are back
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Settings — API Keys — Actions (adaptive)', () => {
  // These tests require at least one existing API key in the table.
  // They skip automatically when the table is empty.

  /** @type {string | null} */
  let firstKeyName = null;

  test.beforeAll(async ({ browser }) => {
    // Probe for existing API keys via direct API call — avoids auth redirect issue
    // that occurs when browser.newContext() creates an unauthenticated context
    const token = readAuthToken();
    if (!token) return;

    const context = await browser.newContext();
    try {
      const res = await context.request.get(
        `${BACKEND_BASE_URL}/api/v1/admin/settings/providers/keys`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok()) {
        const body = await res.json().catch(() => ({}));
        const keys = body.data ?? body.items ?? (Array.isArray(body) ? body : []);
        if (Array.isArray(keys) && keys.length > 0) {
          firstKeyName = keys[0].key_name ?? keys[0].name ?? null;
        }
      }
    } catch {
      // API unreachable — adaptive tests will skip
    }
    await context.close();
  });

  test('Actions → View opens the key detail card', async ({ settingsPage, page }) => {
    if (!firstKeyName) test.skip();

    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();

    // Wait for the table to settle
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 10000 });

    // Find the first Actions button and click it
    const actionsBtn = page.getByRole('button', { name: 'Actions' }).first();
    await expect(actionsBtn).toBeVisible({ timeout: 10000 });
    await actionsBtn.click();

    // Click View in the popover
    await page.getByRole('button', { name: /^view$/i }).first().click();

    // ViewApiKeyCard renders with "Integration Key" heading
    await expect(page.getByText(/integration key/i).first()).toBeVisible({ timeout: 10000 });
  });

  test('search input filters the table by key name', async ({ settingsPage, page }) => {
    if (!firstKeyName) test.skip();

    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();

    const searchInput = page.getByPlaceholder(/search api key/i);
    await expect(searchInput).toBeVisible({ timeout: 10000 });

    // Search for the first key name — filters are applied in-memory
    await searchInput.fill(firstKeyName);

    // After filtering, the key name should still appear in the (now-reduced) table
    // TanStack Virtual renders the visible rows in the viewport
    await expect(page.getByText(firstKeyName).first()).toBeVisible({ timeout: 10000 });

    // Clear search restores all rows
    await searchInput.clear();
    await expect(page.getByText(firstKeyName).first()).toBeVisible({ timeout: 10000 });
  });
});
