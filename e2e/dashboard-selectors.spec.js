// @ts-check
import { test, expect } from './fixtures/index.js';

// ─── Model Selector ────────────────────────────────────────────────────────

test.describe('Dashboard — Model Selector', () => {
  test.beforeEach(async ({ dashboardPage, page }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded(); // waits for "Loading models..." to disappear
    // Wait for tool and database selectors to finish loading so the page is fully interactive.
    // Concurrent async loading can batch React state updates that interfere with Radix DropdownMenu.
    await expect(page.locator('[aria-label="Loading tools..."]')).not.toBeAttached({ timeout: 10000 });
    await expect(page.locator('[aria-label="Loading databases..."]')).not.toBeAttached({ timeout: 10000 });
  });

  test('model selector button is visible after loading', async ({ page }) => {
    // After expectLoaded(), the "Loading models..." button must not be attached.
    await expect(page.locator('[aria-label="Loading models..."]')).not.toBeAttached();

    // Scope to <main> to avoid matching the sidebar Dashboard nav button which also uses .lucide-sparkles.
    const modelBtn = page.locator('main button').filter({ has: page.locator('.lucide-sparkles') });
    await expect(modelBtn).toBeVisible();
    await expect(modelBtn).toBeEnabled();
  });

  test('clicking model selector opens a dropdown with model options', async ({ page }) => {
    // Scope to <main> — sidebar Dashboard nav button also has .lucide-sparkles and appears first in DOM.
    const modelBtn = page.locator('main button').filter({ has: page.locator('.lucide-sparkles') });
    await expect(modelBtn).toBeEnabled({ timeout: 5000 });
    await modelBtn.click();

    // Dropdown menu content becomes visible (Radix DropdownMenu uses role="menu")
    const menuContent = page.locator('[role="menu"]');
    await expect(menuContent).toBeVisible({ timeout: 5000 });

    // At least one selectable item should be present
    await expect(menuContent.locator('[role="menuitemradio"]').first()).toBeVisible({
      timeout: 5000,
    });
  });

  test('selecting a model from the dropdown updates the button label', async ({ page }) => {
    test.setTimeout(60000);
    // Scope to <main> — sidebar Dashboard nav button also has .lucide-sparkles and appears first in DOM.
    const modelBtn = page.locator('main button').filter({ has: page.locator('.lucide-sparkles') });
    await expect(modelBtn).toBeEnabled({ timeout: 5000 });

    await modelBtn.click();
    const menu = page.locator('[role="menu"]');
    await expect(menu).toBeVisible({ timeout: 5000 });

    // Prefer an item that is NOT already selected so onValueChange fires and the label updates.
    // Clicking an already-checked menuitemradio is a no-op in Radix and can leave the menu open.
    const uncheckedItem = menu.locator('[role="menuitemradio"][aria-checked="false"]').first();
    const hasUnchecked = (await uncheckedItem.count()) > 0;

    if (!hasUnchecked) {
      // Only one model available — nothing to switch to; verify the button still shows a label.
      await expect(modelBtn).toHaveAttribute('aria-label', /.+/, { timeout: 5000 });
      return;
    }

    await uncheckedItem.waitFor({ state: 'visible', timeout: 5000 });
    const selectedModelText = ((await uncheckedItem.textContent()) ?? '').trim();
    await uncheckedItem.click();

    // Use toHaveAttribute (retries until React updates the label) instead of getAttribute (one-shot).
    await expect(modelBtn).toHaveAttribute('aria-label', selectedModelText, { timeout: 5000 });
  });
});

// ─── Tool Selector ─────────────────────────────────────────────────────────

test.describe('Dashboard — Tool Selector', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('tool selector button is visible after loading', async ({ page }) => {
    // Tool selector button renders with a Wrench icon
    const toolBtn = page.locator('button').filter({ has: page.locator('.lucide-wrench') });
    await expect(toolBtn).toBeVisible({ timeout: 10000 });
  });

  test('clicking tool selector opens a dropdown', async ({ page }) => {
    // Wait for tools to load (loading spinner disappears)
    await expect(page.locator('[aria-label="Loading tools..."]')).not.toBeAttached({
      timeout: 10000,
    });

    const toolBtn = page.locator('button').filter({ has: page.locator('.lucide-wrench') });
    await expect(toolBtn).toBeEnabled({ timeout: 5000 });
    await toolBtn.click();

    // Dropdown opens
    const menu = page.locator('[role="menu"]');
    await expect(menu).toBeVisible({ timeout: 5000 });
  });
});

// ─── Database Selector ─────────────────────────────────────────────────────

test.describe('Dashboard — Database Selector', () => {
  test.beforeEach(async ({ dashboardPage }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();
  });

  test('database selector button is visible after loading', async ({ page }) => {
    // Wait for the "Loading databases..." state to clear
    await expect(page.locator('[aria-label="Loading databases..."]')).not.toBeAttached({
      timeout: 10000,
    });

    // Scope to <main> — the sidebar "Model Registry" item also uses .lucide-database
    const dbBtn = page.locator('main button').filter({ has: page.locator('.lucide-database') });
    await expect(dbBtn).toBeVisible({ timeout: 5000 });
  });

  test('clicking database selector opens a dropdown', async ({ page }) => {
    await expect(page.locator('[aria-label="Loading databases..."]')).not.toBeAttached({
      timeout: 10000,
    });

    // Scope to <main> — the sidebar "Model Registry" item also uses .lucide-database
    const dbBtn = page.locator('main button').filter({ has: page.locator('.lucide-database') });
    await expect(dbBtn).toBeEnabled({ timeout: 5000 });
    await dbBtn.click();

    const menu = page.locator('[role="menu"]');
    await expect(menu).toBeVisible({ timeout: 5000 });
  });
});

// ─── Download Conversation Button ──────────────────────────────────────────

test.describe('Dashboard — Download Conversation', () => {
  test.describe.configure({ mode: 'serial' });

  test('download button triggers a file download after a conversation is created', async ({
    dashboardPage,
    page,
  }) => {
    await dashboardPage.goto();
    await dashboardPage.expectLoaded();

    // Send a message to create a conversation
    await dashboardPage.sendMessageAndWait('Say exactly: hello');
    await dashboardPage.waitForResponse();

    // The download button appears in the conversation view header
    const downloadBtn = page.getByRole('button', { name: 'Download conversation' });
    await expect(downloadBtn).toBeVisible({ timeout: 10000 });
    await expect(downloadBtn).toBeEnabled();

    // Click and verify a download is triggered
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      downloadBtn.click(),
    ]);
    expect(download.suggestedFilename()).toBeTruthy();
  });
});
