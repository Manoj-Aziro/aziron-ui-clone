// @ts-check
// ApiKeysTable / ConfirmDeleteApiKeyDialog / ViewApiKeyDialog overview / bulk delete UI.
import { test, expect } from './fixtures/index.js';
import { mockProviderKeysApis, SAMPLE_PROVIDER_KEYS } from './utils/settings-helpers.js';

test.describe('Settings — API Keys — Dialogs & Table Actions', () => {
  test.beforeEach(async ({ page, settingsPage }) => {
    await mockProviderKeysApis(page);
    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();
    await settingsPage.goToTab('apiKeys');
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 15000 });
  });

  test('ViewApiKeyCard overview shows key identity sections', async ({ page }) => {
    await page.goto(`/settings/api-keys/view/${encodeURIComponent(SAMPLE_PROVIDER_KEYS[0].key_name)}`);
    await expect(page.getByText('Integration Key').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Key Identity')).toBeVisible();
    await expect(page.getByText('Authentication')).toBeVisible();
    await expect(page.getByText('Model Access Type')).toBeVisible();
    await expect(page.getByText(SAMPLE_PROVIDER_KEYS[0].key_name)).toBeVisible();
  });

  test('ConfirmDeleteApiKeyDialog requires typing DELETE', async ({ page }) => {
    await page.getByText(SAMPLE_PROVIDER_KEYS[0].key_name).first().click({ timeout: 15000 }).catch(() => {});

    // The Actions popover can detach mid-click when the table re-renders.
    // Retry the full open→click-Delete sequence until it lands.
    await expect(async () => {
      await page.keyboard.press('Escape'); // dismiss any stale open popover
      const actionsBtn = page.getByRole('button', { name: 'Actions' }).first();
      await expect(actionsBtn).toBeVisible({ timeout: 5000 });
      await actionsBtn.click();
      await page.getByRole('button', { name: /^Delete$/i }).click();
    }).toPass({ timeout: 15000 });

    await expect(page.getByText(/Delete Provider API Key/i)).toBeVisible();
    const deleteBtn = page.getByRole('button', { name: /Confirm Delete/i });
    await expect(deleteBtn).toBeDisabled();

    await page.getByPlaceholder('DELETE').fill('DELETE');
    await expect(deleteBtn).toBeEnabled();
    await page.getByRole('button', { name: /^Cancel$/i }).click();
    await expect(page.getByText(/Delete Provider API Key/i)).not.toBeVisible();
  });

  test('row checkbox selection shows bulk delete button', async ({ page }) => {
    const rowCheckbox = page.locator('tbody input[type="checkbox"], [role="checkbox"]').first();
    await expect(rowCheckbox).toBeVisible({ timeout: 15000 });
    await rowCheckbox.click();
    await expect(page.getByRole('button', { name: /Delete Selected/i })).toBeVisible();
  });

  test('bulk delete opens confirmation dialog', async ({ page }) => {
    const rowCheckbox = page.locator('tbody input[type="checkbox"], [role="checkbox"]').first();
    await rowCheckbox.click();
    await page.getByRole('button', { name: /Delete Selected/i }).click();
    await expect(page.getByText(/Delete selected API keys/i)).toBeVisible();
    await page.getByRole('button', { name: /^Cancel$/i }).click();
  });

  test('Actions menu exposes Assign User and Disable options', async ({ page }) => {
    const actionsBtn = page.getByRole('button', { name: 'Actions' }).first();
    await actionsBtn.click();
    await expect(page.getByRole('button', { name: /^Assign User$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Disable$/i })).toBeVisible();
  });
});
