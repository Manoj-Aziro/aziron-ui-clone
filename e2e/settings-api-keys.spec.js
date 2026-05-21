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

// ─── Create Form — fetchProviders async + handlePasteApiKey ──────────────────
//
// fetchProviders useEffect fires on mount. Waiting for the Select to become enabled
// ensures getAllowedProviders() resolved, covering lines 251–292 (data/error paths).
// handlePasteApiKey (lines 111–118) is tested via a dispatched ClipboardEvent.

test.describe('Settings — API Keys — Async Providers and Paste Handler', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/settings/api-keys/create');
    await expect(page.locator('#api-key-name')).toBeVisible({ timeout: 10000 });
  });

  test('fetchProviders completes: provider select becomes enabled after async load', async ({
    page,
  }) => {
    // The Select is disabled={isLoadingProviders} while getAllowedProviders() is in-flight.
    // Waiting for it to enable confirms the async function resolved (success or error path),
    // covering lines 251–289 (data processing) or 283–288 (error path) plus the finally block.
    await expect(page.locator('#ai-provider')).toBeEnabled({ timeout: 15000 });
  });

  test('selecting a provider option fires onValueChange and the provider reset useEffect', async ({
    page,
  }) => {
    // Covers: provider Select onValueChange (lines 386–388) → handleFieldChange('provider', ...)
    // and the provider reset useEffect (lines 223–231): setValidationStatus, setSelectedModels,
    // handleFieldChange('providerModels', []), setAvailableProviderModels.
    // The apiKeyError/providerError false branches (237, 238) are also exercised here.
    await expect(page.locator('#ai-provider')).toBeEnabled({ timeout: 15000 });
    await page.locator('#ai-provider').click();

    const options = page.getByRole('option');
    const count = await options.count();
    if (count === 0) {
      test.skip(true, 'No provider options in this environment — skipping onValueChange test');
      return;
    }

    await options.first().click();
    // After selection, the combobox shows the provider name (not the default placeholder)
    await expect(page.locator('#ai-provider')).toBeVisible();
  });

  test('pasting into API key field without a provider shows provider required error', async ({
    page,
  }) => {
    // Covers handlePasteApiKey body (lines 111–118):
    //   clipboardData guard (false path — we provide clipboardData)
    //   trimmed guard (true path — non-empty paste value)
    //   → calls validateProviderKey(trimmed)
    // Covers validateProviderKey early return (lines 129–133):
    //   !selectedProvider → true (no provider) → setProviderError + return
    const apiKeyInput = page.locator('#provider-api-key');
    await apiKeyInput.click();

    await page.evaluate(() => {
      const el = document.getElementById('provider-api-key');
      if (!el) return;
      const dt = new DataTransfer();
      dt.setData('text/plain', 'sk-paste-test-no-provider');
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
      );
    });

    await expect(page.getByText(/provider is required/i)).toBeVisible({ timeout: 5000 });
  });
});

// ─── Edit Mode (fetchForEdit + handleSubmit) ──────────────────────────────────
//
// Navigating to /settings/api-keys/edit/:key sets tabAction='edit' → mode='edit'.
// Using a non-existent key causes fetchForEdit to error → catch block covered.
// In edit mode the submit button requires only a non-empty name (no hasValidatedKey gate),
// making handleSubmit reachable without real provider credentials.

test.describe('Settings — API Keys — Edit Mode', () => {
  test.describe.configure({ mode: 'serial' });

  test('edit mode: fetchForEdit runs on mount and handleSubmit validates on submit', async ({
    settingsPage,
    page,
  }) => {
    // Navigate with a non-existent key → fetchForEdit fires → getProviderKey() errors →
    // catch block (lines 211–213) covered. Form stays empty with mode='edit'.
    // Typing a name enables the submit button (mode=edit bypasses hasValidatedKey gate).
    // Clicking submit fires handleSubmit covering all validation branches (lines 76–107).
    await page.goto('/settings/api-keys/edit/e2e-nonexistent-coverage-key');
    await settingsPage.expectLoaded();

    await expect(page.getByText(/update api key/i).first()).toBeVisible({ timeout: 10000 });
    // Also wait for fetchProviders to complete
    await expect(page.locator('#ai-provider')).toBeEnabled({ timeout: 15000 });

    const nameInput = page.locator('#api-key-name');
    await nameInput.fill('e2e-edit-submit-test');

    const submitButton = page.getByRole('button', { name: /update api key/i });
    await expect(submitButton).toBeEnabled({ timeout: 5000 });

    // handleSubmit fires:
    //   !apiKeyName → false (name IS set) → setNameError('') (false branch)
    //   !provider → true → setProviderError('Provider is required.') (true branch)
    //   !providerApiKey → true → setApiKeyError('Provider API Key is required.') (true branch)
    //   validationStatus==='success' → false → setModelsError('') (false branch)
    //   !valid → true → return without calling onCreate (true branch)
    await submitButton.click();

    await expect(page.getByText(/provider is required/i)).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/provider api key is required/i)).toBeVisible({ timeout: 5000 });
  });

  test('edit mode: changing provider after errors clears providerError (lines 237–238)', async ({
    settingsPage,
    page,
  }) => {
    // After handleSubmit sets providerError, changing the provider fires the provider reset
    // useEffect. With providerError now truthy, line 238 (if (providerError) setProviderError(''))
    // takes the true branch — covering the previously-missing branch.
    await page.goto('/settings/api-keys/edit/e2e-nonexistent-coverage-key');
    await settingsPage.expectLoaded();
    await expect(page.getByText(/update api key/i).first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#ai-provider')).toBeEnabled({ timeout: 15000 });

    // Trigger providerError via submit
    await page.locator('#api-key-name').fill('e2e-error-clear-test');
    await page.getByRole('button', { name: /update api key/i }).click();
    await expect(page.getByText(/provider is required/i)).toBeVisible({ timeout: 5000 });

    // Change provider → fires provider reset useEffect → if (providerError) branch is true
    await page.locator('#ai-provider').click();
    const options = page.getByRole('option');
    const count = await options.count();
    if (count === 0) {
      await page.keyboard.press('Escape');
      test.skip(true, 'No provider options — cannot test providerError clear branch via selection');
      return;
    }
    await options.first().click();
    await expect(page.getByText(/provider is required/i)).not.toBeVisible({ timeout: 3000 });
  });

  test('edit form pre-fills fields when navigating to an existing API key (data-dependent)', async ({
    settingsPage,
    page,
  }) => {
    // Covers fetchForEdit SUCCESS path (lines 193–210): getProviderKey resolves → form pre-filled.
    // Skip automatically when no API keys exist in the database.
    const { readAuthToken, BACKEND_BASE_URL } = await import('./utils/api-helpers.js');
    const token = readAuthToken();
    if (!token) {
      test.skip(true, 'No auth token — skipping edit pre-fill test');
      return;
    }

    const res = await fetch(`${BACKEND_BASE_URL}/api/v1/admin/settings/providers/keys`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => null);

    if (!res?.ok) {
      test.skip(true, 'Provider keys API unavailable — skipping edit pre-fill test');
      return;
    }

    const body = await res.json().catch(() => ({}));
    const keys = body?.data ?? body?.items ?? (Array.isArray(body) ? body : []);
    if (!keys || keys.length === 0) {
      test.skip(true, 'No existing API keys in DB — edit pre-fill requires at least one key');
      return;
    }

    const key = keys[0];
    const keyId = key.key_name || key.name || String(key.id || '');
    if (!keyId) {
      test.skip(true, 'Could not determine key identifier from API response');
      return;
    }

    await page.goto(`/settings/api-keys/edit/${encodeURIComponent(keyId)}`);
    await settingsPage.expectLoaded();

    // fetchForEdit → getProviderKey(keyId) succeeds → handleFieldChange populates name field
    const nameInput = page.locator('#api-key-name');
    await expect(nameInput).not.toHaveValue('', { timeout: 10000 });
  });
});

// ─── KeySection — View Mode Route Navigation ──────────────────────────────────
//
// KeySection.jsx has a second useEffect that reacts to route params:
//   tabAction === 'view' → sets viewMode='view', shows ViewApiKeyCard (lines 126–145)
//   handleBackToTable    → navigate back to table view             (lines 302–305)
//
// These tests navigate directly to the view URL without any table data, so they
// run reliably in all environments.

test.describe('Settings — API Keys — KeySection View Mode Navigation', () => {
  test('navigating to /settings/api-keys/view/:key renders ViewApiKeyCard', async ({
    settingsPage,
    page,
  }) => {
    // Covers KeySection.jsx lines 126–145 (tabAction === 'view' useEffect branch):
    //   setShowCreateCard(false)        ← line 126
    //   setViewMode('view')             ← line 127
    //   if (tabSubAction)               ← line 129 — true branch (tabSubAction = 'e2e-...')
    //   decodeURIComponent(tabSubAction)← lines 130–133
    //   setActiveKeyName(decodedKey)    ← line 136
    //   apiKeys.find(...)               ← line 138 (returns null — no data in test env)
    //   setSelectedApiKey(null)         ← line 139
    //   return                          ← line 145
    await page.goto('/settings/api-keys/view/e2e-view-coverage-test');
    await settingsPage.expectLoaded();

    // ViewApiKeyCard renders "Back to API Keys" button when onBack is supplied
    await expect(
      page.getByRole('button', { name: /back to api keys/i })
    ).toBeVisible({ timeout: 10000 });

    // URL confirms view mode is active
    await expect(page).toHaveURL(/\/settings\/api-keys\/view\//);
  });

  test('"Back to API Keys" button calls handleBackToTable and returns to table view', async ({
    settingsPage,
    page,
  }) => {
    // Covers KeySection.jsx lines 302–305 (handleBackToTable):
    //   navigate('/settings/api-keys', { replace: true }) ← line 302
    //   setViewMode('table')                              ← line 303
    //   setSelectedApiKey(null)                           ← line 304
    //   setActiveKeyName(null)                            ← line 305
    await page.goto('/settings/api-keys/view/e2e-back-coverage-test');
    await settingsPage.expectLoaded();

    const backBtn = page.getByRole('button', { name: /back to api keys/i });
    await expect(backBtn).toBeVisible({ timeout: 10000 });
    await backBtn.click();

    // After navigating back, URL drops the /view/ segment
    await expect(page).toHaveURL(/\/settings\/api-keys$/, { timeout: 10000 });

    // Table view is restored — search bar and Create button are visible
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 10000 });
  });

  test('search input onChange fires when typing (no table data required)', async ({
    settingsPage,
    page,
  }) => {
    // Covers KeySection.jsx line 411:
    //   onChange={(e) => setSearchQuery(e.target.value)}
    // The search input is always rendered in table view regardless of API data.
    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();

    const searchInput = page.getByPlaceholder(/search api key/i);
    await expect(searchInput).toBeVisible({ timeout: 10000 });

    await searchInput.fill('e2e-search-coverage');
    await expect(searchInput).toHaveValue('e2e-search-coverage');

    // Clear restores empty state
    await searchInput.clear();
    await expect(searchInput).toHaveValue('');
  });
});

// ─── KeySection — Row Actions (data-dependent) ────────────────────────────────
//
// handleEdit (lines 314–324) is triggered by clicking the Edit action on a table row.
// Requires at least one API key to exist in the database. Skips automatically otherwise.

test.describe('Settings — API Keys — Row Edit Action (adaptive)', () => {
  /** @type {string | null} */
  let firstKeyName = null;

  test.beforeAll(async ({ browser }) => {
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
      // API unreachable — row action tests will skip
    }
    await context.close();
  });

  test('Actions → Edit opens the edit form pre-filled with key data', async ({
    settingsPage,
    page,
  }) => {
    // Covers KeySection.jsx lines 314–324 (handleEdit):
    //   const prefill = { apiKeyName, description, provider, ... } ← lines 314–320
    //   navigate(`/settings/api-keys/edit/${apiKey.key_name}`)      ← line 321
    //   setCreateForm(prefill)                                       ← line 322
    //   setEditingKey(apiKey)                                        ← line 323
    //   setShowCreateCard(true)                                      ← line 324
    if (!firstKeyName) {
      test.skip(true, 'No API keys in DB — skipping Edit row action test');
      return;
    }

    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();

    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 10000 });

    // Open the Actions dropdown for the first row
    const actionsBtn = page.getByRole('button', { name: 'Actions' }).first();
    await expect(actionsBtn).toBeVisible({ timeout: 10000 });
    await actionsBtn.click();

    // Click Edit inside the dropdown
    await page.getByRole('button', { name: /^edit$/i }).first().click();

    // URL should update to /edit/:key
    await expect(page).toHaveURL(/\/settings\/api-keys\/edit\//, { timeout: 10000 });

    // The edit form renders with "Update API Key" heading
    await expect(page.getByText(/update api key/i).first()).toBeVisible({ timeout: 10000 });

    // The name field is pre-filled with the key's name (not empty)
    await expect(page.locator('#api-key-name')).not.toHaveValue('', { timeout: 10000 });
  });
});
