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
    await vaultsPage.mockVaultsApi();
    await vaultsPage.goto();
    await vaultsPage.expectLoaded();
    const keyNameHeader = page.getByText('Key Name').first();
    await expect(keyNameHeader.or(vaultsPage.emptyTitle)).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Create Vault Dialog', () => {
  test('dialog shows Key Name input field', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await expect(page.locator('#vault-key-name')).toBeVisible();
  });

  test('dialog shows Value textarea', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await expect(page.locator('#vault-value')).toBeVisible();
  });

  test('dialog shows Add to Vault button', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await expect(page.getByRole('button', { name: /Add to Vault|Add Secret/i })).toBeVisible();
  });

  test('key name field accepts input', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await page.locator('#vault-key-name').fill('MY_TEST_KEY');
    await expect(page.locator('#vault-key-name')).toHaveValue('MY_TEST_KEY');
  });

  test('value textarea accepts input', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await page.locator('#vault-value').fill('super-secret-value');
    await expect(page.locator('#vault-value')).toHaveValue('super-secret-value');
  });

  test('submitting empty form shows validation errors', async ({ vaultsPage, page }) => {
    await vaultsPage.goto();
    await vaultsPage.openAddSecretDialog();
    await page.getByRole('button', { name: /Add to Vault|Add Secret/i }).click();
    await expect(page.getByText(/required/i).first()).toBeVisible();
  });
});
