// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Batch 5 — Canvas (real e2e, no mocks).
 *
 * Canvas (Aziron Canvas) is otherwise untested. These tests drive the real pages so the
 * canvas data layer runs against the live backend:
 *   - /canvas        → fetchProjects + fetchModels (canvasSlice) + CanvasProjects page
 *   - /canvas/:id    → fetchProject + fetchMessages + fetchFiles on builder mount
 *   - canvasApiService request helpers
 *
 * Project creation spins up backend pods, so these tests read existing state and skip
 * adaptively rather than creating projects.
 */

test.describe('Canvas', () => {
  test('projects page loads with the canvas heading and hero prompt', async ({ page }) => {
    await page.goto('/canvas');
    await expect(page).toHaveURL(/\/canvas/, { timeout: 15000 });

    // h1 = CANVAS_APP_NAME ('Aziron Canvas'); fetchProjects + fetchModels fire on mount.
    await expect(page.getByRole('heading', { name: 'Aziron Canvas' })).toBeVisible({
      timeout: 15000,
    });
    // HeroPrompt textarea is the primary create affordance.
    await expect(page.getByPlaceholder(/sales dashboard/i)).toBeVisible({ timeout: 10000 });
  });

  test('projects list reaches a terminal state (cards or empty)', async ({ page }) => {
    await page.goto('/canvas');
    await expect(page).toHaveURL(/\/canvas/, { timeout: 15000 });

    // fetchProjects resolves to either the "Your dashboards" grid or the empty state.
    const dashboardsHeading = page.getByText('Your dashboards');
    const emptyState = page.getByText('No dashboards yet');
    await expect(dashboardsHeading.or(emptyState)).toBeVisible({ timeout: 20000 });
  });

  test('opening a project navigates to its builder', async ({ page }) => {
    await page.goto('/canvas');
    await expect(page).toHaveURL(/\/canvas/, { timeout: 15000 });

    const dashboardsHeading = page.getByText('Your dashboards');
    const hasProjects = await dashboardsHeading.isVisible({ timeout: 20000 }).catch(() => false);
    test.skip(!hasProjects, 'No canvas projects in this environment — nothing to open');

    // Each project card is a button wrapping an <h3> with the project name.
    const card = page
      .getByRole('button')
      .filter({ has: page.getByRole('heading', { level: 3 }) })
      .first();
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.click();

    // Builder route mount triggers fetchProject + fetchMessages + fetchFiles.
    await expect(page).toHaveURL(/\/canvas\/[A-Za-z0-9_-]+/, { timeout: 15000 });
  });
});
