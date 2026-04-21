// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Vaults', () => {
  test('page loads with heading and add button', async ({ vaultsPage }) => {
    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    await expect(vaultsPage.addSecretButton).toBeVisible();
  });

  test('Add Secret button opens dialog', async ({ vaultsPage }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
  });

  test('dialog can be dismissed with Cancel', async ({ vaultsPage }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await vaultsPage.cancelButton.click();
    await expect(vaultsPage.createDialog).not.toBeVisible();
  });

  test('table shows Key Name column or empty state', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    // Either the table with secrets or the empty state must be visible
    const keyNameHeader = page.getByText('Key Name').first();
    await expect(keyNameHeader.or(vaultsPage.emptyTitle)).toBeVisible();
  });
});
