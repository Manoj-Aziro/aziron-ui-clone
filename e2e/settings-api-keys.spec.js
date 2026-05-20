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

// ─── Create Form — Field Interactions ────────────────────────────────────────
//
// These tests target uncovered code paths in CreateApiKeyCard.jsx:
//   • fetchProviders useEffect → SelectContent rendering (provider options)
//   • toggleApiKeyVisibility → eye-button click
//   • handleKeyDown → blocks regular typing in the provider API key field
//   • handleFieldChange → filling the name / description inputs
//   • Initial validation status render ("Waiting for validation")

test.describe('Settings — API Keys — Create Form Interactions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/settings/api-keys/create');
    await expect(page.locator('#api-key-name')).toBeVisible({ timeout: 10000 });
  });

  test('validation status shows "Waiting for validation" on initial load', async ({ page }) => {
    await expect(page.getByText(/waiting for validation/i)).toBeVisible({ timeout: 5000 });
  });

  test('provider select opens and renders a listbox', async ({ page }) => {
    const trigger = page.locator('#ai-provider');
    await expect(trigger).toBeVisible();
    await trigger.click();
    // Radix SelectContent mounts as a portal with role="dialog" (not "listbox") in Chromium
    await expect(page.locator('[role="dialog"]')).toBeVisible({ timeout: 5000 });
  });

  test('provider API key input defaults to password type', async ({ page }) => {
    await expect(page.locator('#provider-api-key')).toHaveAttribute('type', 'password');
  });

  test('eye button is visible with "Show API key" label on initial load', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Show API key' })).toBeVisible();
  });

  test('clicking eye button toggles provider API key visibility', async ({ page }) => {
    const showBtn = page.getByRole('button', { name: 'Show API key' });
    await showBtn.click();
    // Input flips to text type and button label flips
    await expect(page.locator('#provider-api-key')).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Hide API key' })).toBeVisible();
    // Toggle back to hidden
    await page.getByRole('button', { name: 'Hide API key' }).click();
    await expect(page.locator('#provider-api-key')).toHaveAttribute('type', 'password');
  });

  test('regular typing in provider API key field is blocked by handleKeyDown', async ({
    page,
  }) => {
    const keyInput = page.locator('#provider-api-key');
    await keyInput.click();
    // handleKeyDown calls preventDefault for all non-navigation keys
    await page.keyboard.type('sk-blocked-value');
    await expect(keyInput).toHaveValue('');
  });

  test('filling API Key Name field updates the input value', async ({ page }) => {
    const nameInput = page.locator('#api-key-name');
    await nameInput.fill('E2E Coverage Test Key');
    await expect(nameInput).toHaveValue('E2E Coverage Test Key');
  });

  test('filling description textarea updates its value', async ({ page }) => {
    const descInput = page.locator('#api-key-description');
    await descInput.fill('Created by automated E2E coverage test.');
    await expect(descInput).toHaveValue('Created by automated E2E coverage test.');
  });

  test('submit button remains disabled when name is filled but key not validated', async ({
    page,
  }) => {
    await page.locator('#api-key-name').fill('Some Key Name');
    // Button requires hasValidatedKey (validationStatus === "success") — still disabled
    const submitBtn = page.getByRole('button', { name: /^create api key$/i }).last();
    await expect(submitBtn).toBeDisabled();
  });
});
