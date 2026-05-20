// @ts-check
import { test, expect } from './fixtures/index.js';

// Note: Delete and Fork are both marked // TODO in Flows.jsx — only list display is testable.
// These tests are adaptive: they verify the correct state (flow cards or empty state) after
// the initial data load completes, without assuming whether flows exist in the environment.

test.describe('Flows — List State', () => {
  test.beforeEach(async ({ flowsPage }) => {
    await flowsPage.goto();
    await flowsPage.expectLoaded();
  });

  test('page shows flow cards or empty state after data loads', async ({ page }) => {
    // The stats toolbar (role="toolbar") appears when flows exist and loading is done.
    // The empty state shows "No flows yet" when the list is empty.
    const statsToolbar = page.getByRole('toolbar', { name: /filter flows/i });
    const emptyTitle = page.getByText(/no flows yet/i);

    // Wait for one of the two terminal states
    await expect(statsToolbar.or(emptyTitle)).toBeVisible({ timeout: 20000 });
  });

  test('flow cards show name and run stats when flows exist', async ({ page }) => {
    const statsToolbar = page.getByRole('toolbar', { name: /filter flows/i });

    let hasFlows = false;
    try {
      await expect(statsToolbar).toBeVisible({ timeout: 20000 });
      hasFlows = true;
    } catch {
      // No flows — skip remainder of this test
      test.skip(true, 'No flows found in this environment — skipping card structure assertions');
      return;
    }

    if (!hasFlows) return;

    // Flow cards render as buttons in a grid — each contains "runs" in the footer
    const firstCard = page.locator('[role="button"]').filter({ hasText: /\d+ runs/ }).first();
    await expect(firstCard).toBeVisible({ timeout: 10000 });

    // The card footer shows run count, step count, and last-run time
    await expect(firstCard).toContainText(/runs/);
    await expect(firstCard).toContainText(/step/);
  });

  test('search input is visible when flows exist', async ({ page }) => {
    const statsToolbar = page.getByRole('toolbar', { name: /filter flows/i });

    try {
      await expect(statsToolbar).toBeVisible({ timeout: 20000 });
    } catch {
      test.skip(true, 'No flows in this environment — search bar is not rendered when list is empty');
      return;
    }

    // Search bar is rendered only when hasFlows is true
    await expect(page.getByLabel('Search flows')).toBeVisible({ timeout: 5000 });
  });

  test('flow count chips are visible in the stats toolbar when flows exist', async ({ page }) => {
    const statsToolbar = page.getByRole('toolbar', { name: /filter flows/i });

    try {
      await expect(statsToolbar).toBeVisible({ timeout: 20000 });
    } catch {
      test.skip(true, 'No flows in this environment');
      return;
    }

    // Toolbar has filter buttons: "N flows", "public", "private", "error"
    await expect(statsToolbar.getByText(/flows/)).toBeVisible({ timeout: 5000 });
    await expect(statsToolbar.getByText('public')).toBeVisible({ timeout: 5000 });
    await expect(statsToolbar.getByText('private')).toBeVisible({ timeout: 5000 });
  });

  test('empty state shows Create Flow button when no flows exist', async ({ page }) => {
    const emptyTitle = page.getByText(/no flows yet/i);
    const statsToolbar = page.getByRole('toolbar', { name: /filter flows/i });

    // Wait for terminal state
    await expect(emptyTitle.or(statsToolbar)).toBeVisible({ timeout: 20000 });

    const isEmpty = await emptyTitle.isVisible();
    if (!isEmpty) {
      test.skip(true, 'Flows exist in this environment — empty state not shown');
      return;
    }

    // Empty state button has data-testid="create-flow-button"
    await expect(page.getByTestId('create-flow-button')).toBeVisible({ timeout: 5000 });
  });
});
