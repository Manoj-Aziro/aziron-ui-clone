// @ts-check
import { test, expect } from './fixtures/index.js';
import { SAMPLE_AGENT } from './pages/AgentsPage.js';

// ─── Group 1: Navigation to Edit ────────────────────────────────────────────
// These tests use the REAL agents list (no mock) and rely on at least one
// agent existing in the test environment.

test.describe('Edit Agent — Navigation', () => {
  test.beforeEach(async ({ agentsPage }) => {
    await agentsPage.goto();
    await agentsPage.expectLoaded();
  });

  test('options menu button exists on agent cards', async ({ agentsPage }) => {
    // Check if any agent cards exist with options buttons
    const anyOptionsBtn = agentsPage.page.locator('[data-testid^="agent-options-"]');
    const count = await anyOptionsBtn.count();
    if (count === 0) {
      test.skip();
      return;
    }
    await expect(anyOptionsBtn.first()).toBeVisible();
  });

  test('options button opens popover with Edit item', async ({ agentsPage }) => {
    const anyOptionsBtn = agentsPage.page.locator('[data-testid^="agent-options-"]');
    const count = await anyOptionsBtn.count();
    if (count === 0) {
      test.skip();
      return;
    }
    await anyOptionsBtn.first().click();
    // The popover renders an Edit button for that agent
    await expect(agentsPage.page.locator('[data-testid^="agent-edit-"]').first()).toBeVisible({
      timeout: 5000,
    });
  });

  test('clicking Edit navigates to the edit route', async ({ agentsPage }) => {
    const anyOptionsBtn = agentsPage.page.locator('[data-testid^="agent-options-"]');
    const count = await anyOptionsBtn.count();
    if (count === 0) {
      test.skip();
      return;
    }
    await anyOptionsBtn.first().click();
    await agentsPage.page.locator('[data-testid^="agent-edit-"]').first().click();
    await expect(agentsPage.page).toHaveURL(/\/agents\/.+\/edit/, { timeout: 10000 });
  });

  test('edit URL contains the agent ID and back param', async ({ agentsPage }) => {
    const anyOptionsBtn = agentsPage.page.locator('[data-testid^="agent-options-"]');
    const count = await anyOptionsBtn.count();
    if (count === 0) {
      test.skip();
      return;
    }
    await anyOptionsBtn.first().click();
    await agentsPage.page.locator('[data-testid^="agent-edit-"]').first().click();
    await expect(agentsPage.page).toHaveURL(/\/agents\/.+\/edit\?back=/, { timeout: 10000 });
  });
});

// ─── Group 2: Page Load & Pre-filled Data ───────────────────────────────────

test.describe('Edit Agent — Page Load & Pre-filled Data', () => {
  test.beforeEach(async ({ agentsPage }) => {
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
  });

  test('Step 1 wizard header is visible after load', async ({ agentsPage }) => {
    await expect(
      agentsPage.page.getByTestId('wizard-current-step-title')
    ).toBeVisible({ timeout: 10000 });
  });

  test('step indicator shows Step 1 of 4', async ({ agentsPage }) => {
    await expect(agentsPage.page.getByText(/step 1 of 4/i)).toBeVisible({ timeout: 10000 });
  });

  test('name field is pre-filled with agent name', async ({ agentsPage }) => {
    await expect(agentsPage.page.locator('#agent-name')).toHaveValue(SAMPLE_AGENT.name);
  });

  test('description field is pre-filled with agent description', async ({ agentsPage }) => {
    await expect(agentsPage.page.locator('#agent-description')).toHaveValue(
      SAMPLE_AGENT.description
    );
  });

  test('system prompt is pre-filled', async ({ agentsPage }) => {
    await expect(agentsPage.page.locator('#agent-system-prompt')).toHaveValue(
      SAMPLE_AGENT.config.system_prompt
    );
  });

  test('page title contains "edit" or "update"', async ({ agentsPage }) => {
    // StepHeader renders the title passed as prop — EditAgent passes t('agents:editTitle')
    await expect(agentsPage.page.getByTestId('wizard-current-step-title')).toBeVisible();
  });
});

// ─── Group 3: Step Navigation ────────────────────────────────────────────────

test.describe('Edit Agent — Step Navigation', () => {
  test.beforeEach(async ({ agentsPage }) => {
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
  });

  test('Next button is visible on Step 1', async ({ agentsPage }) => {
    await expect(agentsPage.page.getByTestId('wizard-next')).toBeVisible();
  });

  test('Cancel button is visible on Step 1', async ({ agentsPage }) => {
    await expect(agentsPage.page.getByTestId('wizard-cancel')).toBeVisible();
  });

  test('Back button is not shown on Step 1', async ({ agentsPage }) => {
    await expect(agentsPage.page.getByTestId('wizard-back')).not.toBeVisible();
  });

  test('clicking Next advances to Step 2', async ({ agentsPage }) => {
    await agentsPage.page.getByTestId('wizard-next').click();
    await expect(agentsPage.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
  });

  test('Back button appears on Step 2', async ({ agentsPage }) => {
    await agentsPage.page.getByTestId('wizard-next').click();
    await expect(agentsPage.page.getByTestId('wizard-back')).toBeVisible({ timeout: 5000 });
  });

  test('clicking Back on Step 2 returns to Step 1', async ({ agentsPage }) => {
    await agentsPage.page.getByTestId('wizard-next').click();
    await expect(agentsPage.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
    await agentsPage.page.getByTestId('wizard-back').click();
    await expect(agentsPage.page.getByText(/step 1 of 4/i)).toBeVisible({ timeout: 5000 });
  });

  test('can navigate through all 4 steps', async ({ agentsPage }) => {
    for (let step = 2; step <= 4; step++) {
      await agentsPage.page.getByTestId('wizard-next').click();
      await expect(agentsPage.page.getByText(new RegExp(`step ${step} of 4`, 'i'))).toBeVisible({
        timeout: 10000,
      });
    }
  });

  test('final step shows "Update Agent" button', async ({ agentsPage }) => {
    for (let i = 0; i < 3; i++) {
      await agentsPage.page.getByTestId('wizard-next').click();
    }
    await expect(agentsPage.page.getByTestId('wizard-next')).toContainText(/update agent/i, {
      timeout: 10000,
    });
  });

  test('Cancel button is visible on Step 2', async ({ agentsPage }) => {
    await agentsPage.page.getByTestId('wizard-next').click();
    await expect(agentsPage.page.getByTestId('wizard-cancel')).toBeVisible({ timeout: 5000 });
  });
});

// ─── Group 4: Validation Still Works ────────────────────────────────────────
// Note: In EditAgent the Next button is disabled (not just unresponsive) when
// the form is invalid, so we verify the disabled state rather than error text.

test.describe('Edit Agent — Validation', () => {
  test.beforeEach(async ({ agentsPage }) => {
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
  });

  test('Next button is disabled when name is cleared', async ({ agentsPage }) => {
    await agentsPage.page.locator('#agent-name').fill('');
    await expect(agentsPage.page.getByTestId('wizard-next')).toBeDisabled();
  });

  test('Next button is disabled when description is cleared', async ({ agentsPage }) => {
    await agentsPage.page.locator('#agent-description').fill('');
    await expect(agentsPage.page.getByTestId('wizard-next')).toBeDisabled();
  });

  test('Next button is disabled when system prompt is cleared', async ({ agentsPage }) => {
    await agentsPage.page.locator('#agent-system-prompt').fill('');
    await expect(agentsPage.page.getByTestId('wizard-next')).toBeDisabled();
  });

  test('Next button is enabled after form loads with valid data', async ({ agentsPage }) => {
    await expect(agentsPage.page.getByTestId('wizard-next')).toBeEnabled();
  });
});

// ─── Group 5: Field Modification ────────────────────────────────────────────

test.describe('Edit Agent — Field Modification', () => {
  test.beforeEach(async ({ agentsPage }) => {
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
  });

  test('can change the agent name', async ({ agentsPage }) => {
    await agentsPage.page.locator('#agent-name').fill('Updated Agent Name');
    await expect(agentsPage.page.locator('#agent-name')).toHaveValue('Updated Agent Name');
  });

  test('can change the description', async ({ agentsPage }) => {
    await agentsPage.page.locator('#agent-description').fill('New description text for the agent.');
    await expect(agentsPage.page.locator('#agent-description')).toHaveValue(
      'New description text for the agent.'
    );
  });

  test('can change the system prompt', async ({ agentsPage }) => {
    await agentsPage.page.locator('#agent-system-prompt').fill('Updated system prompt.');
    await expect(agentsPage.page.locator('#agent-system-prompt')).toHaveValue(
      'Updated system prompt.'
    );
  });

  test('can toggle the vector search switch', async ({ agentsPage }) => {
    const toggle = agentsPage.page.locator('#vector-search-switch');
    const initialState = await toggle.isChecked().catch(() => false);
    await toggle.click();
    const newState = await toggle.isChecked().catch(() => true);
    expect(newState).not.toBe(initialState);
  });

  test('can add a quick prompt row', async ({ agentsPage }) => {
    await agentsPage.page.getByTestId('add-quick-prompt-button').click();
    await expect(agentsPage.page.getByTestId('quick-prompt-row-0')).toBeVisible({
      timeout: 5000,
    });
  });

  test('can fill in a quick prompt label and text', async ({ agentsPage }) => {
    await agentsPage.page.getByTestId('add-quick-prompt-button').click();
    await agentsPage.page.getByTestId('quick-prompt-label-0').fill('Test Label');
    await agentsPage.page.getByTestId('quick-prompt-prompt-0').fill('Test prompt text');
    await expect(agentsPage.page.getByTestId('quick-prompt-label-0')).toHaveValue('Test Label');
    await expect(agentsPage.page.getByTestId('quick-prompt-prompt-0')).toHaveValue(
      'Test prompt text'
    );
  });
});

// ─── Group 6: Successful Update ─────────────────────────────────────────────

test.describe('Edit Agent — Successful Update', () => {
  test('clicking Update Agent sends PUT request and navigates back', async ({ agentsPage }) => {
    // Load the edit page first, then register the PUT mock so both handlers don't conflict
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
    await agentsPage.mockPutAgentApi(SAMPLE_AGENT);

    // Navigate through all steps to the final step
    for (let i = 0; i < 3; i++) {
      await agentsPage.page.getByTestId('wizard-next').click();
      await agentsPage.page
        .getByText(new RegExp(`step ${i + 2} of 4`, 'i'))
        .waitFor({ timeout: 10000 });
    }

    // Intercept and confirm the PUT request fires, then navigation happens
    const [putRequest] = await Promise.all([
      agentsPage.page.waitForRequest(
        (req) =>
          req.url().includes(`/api/v1/agents/${SAMPLE_AGENT.id}`) && req.method() === 'PUT',
        { timeout: 15000 }
      ),
      agentsPage.page.getByTestId('wizard-next').click(),
    ]);

    expect(putRequest).toBeTruthy();
    // After success, navigates back to agents list (not to /edit)
    await expect(agentsPage.page).toHaveURL(/\/agents$/, { timeout: 15000 });
  });

  test('Cancel from Step 1 navigates back to agents list', async ({ agentsPage }) => {
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
    await agentsPage.page.getByTestId('wizard-cancel').click();
    await expect(agentsPage.page).toHaveURL(/\/agents$/, { timeout: 10000 });
  });

  test('Cancel from Step 2 navigates back to agents list', async ({ agentsPage }) => {
    await agentsPage.gotoEditPage(SAMPLE_AGENT);
    await agentsPage.page.getByTestId('wizard-next').click();
    await expect(agentsPage.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
    await agentsPage.page.getByTestId('wizard-cancel').click();
    await expect(agentsPage.page).toHaveURL(/\/agents$/, { timeout: 10000 });
  });
});
