// @ts-check
// SupportSection — documentation, tutorials, and contact cards.
import { test, expect } from './fixtures/index.js';

test.describe('Settings — Support', () => {
  test.beforeEach(async ({ settingsPage }) => {
    await settingsPage.goto('support');
    await settingsPage.expectLoaded();
    await settingsPage.goToTab('support');
  });

  test('Support tab is active', async ({ settingsPage }) => {
    await expect(settingsPage.supportTab).toHaveAttribute('data-state', 'active');
  });

  test('renders all three support cards', async ({ page }) => {
    await expect(page.getByText('Documentation').first()).toBeVisible();
    await expect(page.getByText('Tutorials').first()).toBeVisible();
    await expect(page.getByText('Support').nth(1)).toBeVisible();
  });

  test('documentation card shows View documentation action', async ({ page }) => {
    await expect(page.getByText(/View documentation/i)).toBeVisible();
  });

  test('tutorials card shows Watch now action', async ({ page }) => {
    await expect(page.getByText(/Watch now/i)).toBeVisible();
  });

  test('contact card opens Teams support link', async ({ page, context }) => {
    const popupPromise = context.waitForEvent('page');
    await page.getByRole('button', { name: /Contact support/i }).click();
    const popup = await popupPromise;
    await expect(popup).toHaveURL(/teams\.microsoft\.com/);
    await popup.close();
  });

  test('documentation and tutorial cards render action buttons', async ({ page }) => {
    await expect(page.getByRole('button', { name: /View documentation|Browse Docs/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Watch now|Watch Now/i })).toBeVisible();
  });
});
