// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Agents', () => {
  test('page loads with heading and create button', async ({ agentsPage }) => {
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await expect(agentsPage.createButton).toBeVisible();
  });

  test('page subtitle is visible', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await expect(page.getByText('Manage your AI agents')).toBeVisible();
  });

  test('Create Agent button navigates to /create-agent', async ({ agentsPage }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
  });

  test('create agent wizard shows first step', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    await expect(page.getByLabel('Agent name')).toBeVisible();
  });

  test('create agent wizard has Next and Cancel buttons', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });
});

test.describe('Create Agent Flow', () => {
  test('Cancel button returns to agents list', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/agents/);
  });

  test('Next button is disabled on empty form', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test('agent name field accepts input', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    const nameField = page.locator('#agent-name');
    await nameField.fill('My Test Agent');
    await expect(nameField).toHaveValue('My Test Agent');
  });

  test('description field accepts input', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    const descField = page.locator('#agent-description');
    await descField.fill('A test agent description');
    await expect(descField).toHaveValue('A test agent description');
  });

  test('partial form fill keeps Next disabled', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    await page.locator('#agent-name').fill('Feature Test Agent');
    // Name alone is not enough — description, systemPrompt, llmProvider, llmModel also required
    await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test('wizard step indicator shows 4 total steps', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    await expect(page.getByText(/step 1 of 4/i)).toBeVisible();
  });
});

test.describe('Create Agent — Step 1 Advanced: Quick Prompts', () => {
  test.beforeEach(async ({ agentsPage, page }) => {
    test.setTimeout(60000);
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible({ timeout: 15000 });
  });

  test('advanced config section is visible', async ({ page }) => {
    await expect(page.getByTestId('advanced-config-section')).toBeVisible();
  });

  test('vector search switch is visible', async ({ page }) => {
    await expect(page.locator('#vector-search-switch')).toBeVisible();
  });

  test('RAG mode switch is visible', async ({ page }) => {
    await expect(page.locator('#is-rag-switch')).toBeVisible();
  });

  test('vector search switch is toggleable', async ({ page }) => {
    const switchEl = page.locator('#vector-search-switch');
    const before = await switchEl.isChecked();
    await switchEl.click();
    const after = await switchEl.isChecked();
    expect(after).toBe(!before);
  });

  test('RAG mode switch is toggleable', async ({ page }) => {
    const switchEl = page.locator('#is-rag-switch');
    const before = await switchEl.isChecked();
    await switchEl.click();
    const after = await switchEl.isChecked();
    expect(after).toBe(!before);
  });

  test('add quick prompt button is visible', async ({ page }) => {
    await expect(page.getByTestId('add-quick-prompt-button')).toBeVisible();
  });

  test('clicking add quick prompt creates a new row', async ({ page }) => {
    await page.getByTestId('add-quick-prompt-button').click();
    await expect(page.getByTestId('quick-prompts-list')).toBeVisible();
    await expect(page.getByTestId('quick-prompt-row-0')).toBeVisible();
  });

  test('quick prompt row has label and prompt inputs', async ({ page }) => {
    await page.getByTestId('add-quick-prompt-button').click();
    await expect(page.getByTestId('quick-prompt-label-0')).toBeVisible();
    await expect(page.getByTestId('quick-prompt-prompt-0')).toBeVisible();
  });

  test('quick prompt label input accepts text', async ({ page }) => {
    await page.getByTestId('add-quick-prompt-button').click();
    await page.getByTestId('quick-prompt-label-0').fill('Hello');
    await expect(page.getByTestId('quick-prompt-label-0')).toHaveValue('Hello');
  });

  test('quick prompt prompt input accepts text', async ({ page }) => {
    await page.getByTestId('add-quick-prompt-button').click();
    await page.getByTestId('quick-prompt-prompt-0').fill('Say hello to the user');
    await expect(page.getByTestId('quick-prompt-prompt-0')).toHaveValue('Say hello to the user');
  });

  test('delete button removes the quick prompt row', async ({ page }) => {
    await page.getByTestId('add-quick-prompt-button').click();
    await expect(page.getByTestId('quick-prompt-row-0')).toBeVisible();
    await page.getByTestId('quick-prompt-delete-0').click();
    await expect(page.getByTestId('quick-prompts-list')).not.toBeVisible();
  });

  test('can add up to 5 quick prompts', async ({ page }) => {
    const addBtn = page.getByTestId('add-quick-prompt-button');
    for (let i = 0; i < 5; i++) {
      await addBtn.click();
    }
    for (let i = 0; i < 5; i++) {
      await expect(page.getByTestId(`quick-prompt-row-${i}`)).toBeVisible();
    }
    await expect(addBtn).toBeDisabled();
  });

  test('category and use-case fields are visible and disabled', async ({ page }) => {
    await expect(page.locator('#agent-category')).toBeVisible();
    await expect(page.locator('#agent-category')).toBeDisabled();
    await expect(page.locator('#agent-use-case')).toBeVisible();
    await expect(page.locator('#agent-use-case')).toBeDisabled();
  });
});

test.describe('Create Agent — Step 2: Attach Vector DB', () => {
  test.beforeEach(async ({ agentsPage }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await agentsPage.completeStep1AndNext();
  });

  test('step indicator shows Step 2 of 4', async ({ page }) => {
    await expect(page.getByText(/step 2 of 4/i)).toBeVisible();
  });

  test('step title shows Attach Vector DB', async ({ page }) => {
    await expect(page.getByTestId('wizard-current-step-title')).toHaveText(/attach vector db/i);
  });

  test('shows Select Vector Database label', async ({ page }) => {
    // Label renders "Select Vector Database (Optional)" — scope to <label> to avoid hint-text collision
    await expect(page.locator('label').filter({ hasText: 'Select Vector Database' })).toBeVisible();
  });

  test('step is marked as Optional', async ({ page }) => {
    // exact: true avoids matching the paragraph that contains "optional" as a substring
    await expect(page.getByText('(Optional)', { exact: true })).toBeVisible();
  });

  test('shows Create Database button', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Create Database' })).toBeVisible();
  });

  test('shows database cards or empty state after loading', async ({ page }) => {
    // Wait for loading spinner to disappear, then check one of the two post-load states
    await expect(page.getByText('Loading vector databases...')).not.toBeVisible({ timeout: 15000 });
    const emptyState = page.getByText('No vector databases available');
    // Each database card footer shows "N Files"
    const dbCard = page.getByText(/\d+ Files/).first();
    await expect(emptyState.or(dbCard)).toBeVisible({ timeout: 5000 });
  });

  test('Next button is enabled (optional step — no required fields)', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  test('Back button navigates back to Step 1', async ({ page }) => {
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText(/step 1 of 4/i)).toBeVisible();
  });

  test('Create Database button opens the Create Database dialog', async ({ page }) => {
    await page.getByTestId('create-database-button').click();
    await expect(page.getByTestId('create-db-dialog')).toBeVisible();
  });

  test('Create Database dialog has database name field', async ({ page }) => {
    await page.getByTestId('create-database-button').click();
    await expect(page.locator('#vector-db-name')).toBeVisible();
  });

  test('Create Database dialog has description field', async ({ page }) => {
    await page.getByTestId('create-database-button').click();
    await expect(page.locator('#vector-db-description')).toBeVisible();
  });

  test('Create Database dialog has file upload field', async ({ page }) => {
    await page.getByTestId('create-database-button').click();
    await expect(page.locator('#vector-db-files')).toBeVisible();
  });

  test('Create Database dialog Cancel closes the dialog', async ({ page }) => {
    await page.getByTestId('create-database-button').click();
    await expect(page.getByTestId('create-db-dialog')).toBeVisible();
    await page.getByTestId('create-db-cancel').click();
    await expect(page.getByTestId('create-db-dialog')).not.toBeVisible();
  });

  test('Create Database dialog shows validation errors on empty submit', async ({ page }) => {
    await page.getByTestId('create-database-button').click();
    await page.getByTestId('create-db-submit').click();
    await expect(page.getByText('Database name is required.')).toBeVisible();
    await expect(page.getByText('Description is required.')).toBeVisible();
  });
});

test.describe('Create Agent — Step 3: Tool Configuration', () => {
  test.beforeEach(async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await agentsPage.completeStep1AndNext(); // now on step 2
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/step 3 of 4/i)).toBeVisible({ timeout: 10000 });
  });

  test('step indicator shows Step 3 of 4', async ({ page }) => {
    await expect(page.getByText(/step 3 of 4/i)).toBeVisible();
  });

  test('step title shows Tool Configuration', async ({ page }) => {
    await expect(page.getByTestId('wizard-current-step-title')).toHaveText(/tool configuration/i);
  });

  test('shows Tool categories heading', async ({ page }) => {
    await expect(page.getByText('Tool categories')).toBeVisible();
  });

  test('shows description text for tool categories', async ({ page }) => {
    await expect(
      page.getByText('Connect integrations that your agent can rely on for actions.')
    ).toBeVisible();
  });

  test('shows tool cards, empty state, or loading spinner', async ({ page }) => {
    const toolCard = page.locator('.grid > *').first();
    const emptyState = page.getByText('No tool categories are available yet.');
    const loadingState = page.getByText('Loading categories...');
    await expect(toolCard.or(emptyState).or(loadingState)).toBeVisible({ timeout: 15000 });
  });

  test('Next button is enabled (no required tool selection)', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  test('Back button returns to Step 2', async ({ page }) => {
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText(/step 2 of 4/i)).toBeVisible();
  });
});

test.describe('Create Agent — Step 3: Tool Tile & Configuration Dialog', () => {
  test.beforeEach(async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await agentsPage.completeStep1AndNext(); // now on step 2
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/step 3 of 4/i)).toBeVisible({ timeout: 10000 });
    // Wait for tool content to finish loading
    await page.getByText('Loading categories...').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  });

  test('tool tile or empty state is visible', async ({ page }) => {
    const noTools = page.getByText('No tool categories are available yet.');
    const anyTile = page.locator('[data-testid^="tool-tile-card-"]').first();
    await expect(noTools.or(anyTile)).toBeVisible({ timeout: 10000 });
  });

  test('configure button on tile opens ConfigurationDialog', async ({ page }) => {
    const configureBtn = page.locator('[data-testid^="configure-tile-"]').first();
    if (!(await configureBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
      test.skip();
      return;
    }
    await configureBtn.click();
    await expect(page.getByTestId('tool-config-dialog')).toBeVisible();
  });

  test('ConfigurationDialog shows Save configuration button', async ({ page }) => {
    const configureBtn = page.locator('[data-testid^="configure-tile-"]').first();
    if (!(await configureBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
      test.skip();
      return;
    }
    await configureBtn.click();
    await expect(page.getByTestId('tool-config-save')).toBeVisible();
  });

  test('ConfigurationDialog Cancel closes the dialog', async ({ page }) => {
    const configureBtn = page.locator('[data-testid^="configure-tile-"]').first();
    if (!(await configureBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
      test.skip();
      return;
    }
    await configureBtn.click();
    await expect(page.getByTestId('tool-config-dialog')).toBeVisible();
    await page.getByTestId('tool-config-cancel').click();
    await expect(page.getByTestId('tool-config-dialog')).not.toBeVisible();
  });
});

test.describe('Create Agent — Step 4: Summary', () => {
  test.beforeEach(async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await agentsPage.completeStep1AndNext(); // now on step 2
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/step 3 of 4/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/step 4 of 4/i)).toBeVisible({ timeout: 10000 });
  });

  test('step indicator shows Step 4 of 4', async ({ page }) => {
    await expect(page.getByText(/step 4 of 4/i)).toBeVisible();
  });

  test('step title shows Summary', async ({ page }) => {
    await expect(page.getByTestId('wizard-current-step-title')).toHaveText(/summary/i);
  });

  test('shows Review configuration heading', async ({ page }) => {
    await expect(page.getByText('Review configuration')).toBeVisible();
  });

  test('shows Agent Details summary card', async ({ page }) => {
    // "Agent Details" appears in both the WizardStepper header and the SummaryCard.
    // Scope to .wizard-step (wraps only the current step content) to target the card title.
    await expect(page.locator('.wizard-step').getByText('Agent Details')).toBeVisible();
  });

  test('shows Knowledge & Vectors summary card', async ({ page }) => {
    await expect(page.getByText('Knowledge & Vectors')).toBeVisible();
  });

  test('shows Tool Configurations summary card', async ({ page }) => {
    // WizardStepper step title is "Tool Configuration" (no s); card title is "Tool Configurations"
    await expect(page.getByText('Tool Configurations', { exact: true })).toBeVisible();
  });

  test('final step shows Create Agent button instead of Next', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Create Agent' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next' })).not.toBeVisible();
  });

  test('summary reflects the entered agent name', async ({ page }) => {
    await expect(page.getByText('E2E Test Agent')).toBeVisible();
  });

  test('Back button returns to Step 3', async ({ page }) => {
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText(/step 3 of 4/i)).toBeVisible();
  });
});
