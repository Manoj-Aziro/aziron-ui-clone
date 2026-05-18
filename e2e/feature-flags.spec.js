// @ts-check
// Runs in the authenticated project (chromium).
// In non-production environments DISABLE_FEATURES is empty, so all feature-flagged
// routes (/logs, /connectors, /workspace) are accessible. These tests verify that
// the pages load (not redirected to /dashboard) and render their expected content.
import { test, expect } from './fixtures/index.js';

test.describe('Feature-flagged Pages — /logs', () => {
  test('navigating to /logs loads the page (not redirected)', async ({ page }) => {
    await page.goto('/logs');
    await expect(page).toHaveURL(/\/logs/, { timeout: 10000 });
  });

  test('/logs renders a heading element', async ({ page }) => {
    await page.goto('/logs');
    await expect(page).toHaveURL(/\/logs/, { timeout: 10000 });
    // The Logs page renders an h1 with the i18n title key.
    // We verify a heading is present — the text depends on loaded translations.
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });
  });

  test('/logs renders an article/content section', async ({ page }) => {
    await page.goto('/logs');
    await expect(page).toHaveURL(/\/logs/, { timeout: 10000 });
    // Logs.jsx wraps placeholder content in <article>
    await expect(page.locator('article').first()).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Feature-flagged Pages — /connectors', () => {
  test('navigating to /connectors loads the page (not redirected)', async ({ page }) => {
    await page.goto('/connectors');
    await expect(page).toHaveURL(/\/connectors/, { timeout: 10000 });
  });

  test('/connectors renders the "Connectors" heading', async ({ page }) => {
    await page.goto('/connectors');
    await expect(page).toHaveURL(/\/connectors/, { timeout: 10000 });
    // Connectors.jsx uses hardcoded fallback text 'Connectors' for the h1
    await expect(page.getByRole('heading', { name: /connectors/i })).toBeVisible({
      timeout: 10000,
    });
  });

  test('/connectors renders descriptive text about integrations', async ({ page }) => {
    await page.goto('/connectors');
    await expect(page).toHaveURL(/\/connectors/, { timeout: 10000 });
    // Hardcoded fallback: 'Configure integrations and data pipelines...'
    await expect(
      page.getByText(/configure integrations/i)
    ).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Feature-flagged Pages — /workspace', () => {
  test('navigating to /workspace loads the page (not redirected)', async ({ page }) => {
    await page.goto('/workspace');
    await expect(page).toHaveURL(/\/workspace/, { timeout: 10000 });
  });

  test('/workspace renders page content', async ({ page }) => {
    await page.goto('/workspace');
    await expect(page).toHaveURL(/\/workspace/, { timeout: 10000 });
    // Workspace.jsx renders a main section. The PulseIDE embed may take time to load,
    // so we assert the page itself is present without waiting for the iframe.
    await expect(page.locator('main, section, [data-workspace], h1').first()).toBeVisible({
      timeout: 15000,
    });
  });
});
