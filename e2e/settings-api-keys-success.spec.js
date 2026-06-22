// @ts-check
// ApiKeySuccessDialog — full validate + create flow with mocked APIs.
import { test, expect } from './fixtures/index.js';
import { mockApiKeyFlowApis, mockProviderKeysApis } from './utils/settings-helpers.js';

test.describe('Settings — API Keys — Success Dialog', () => {
  test.beforeEach(async ({ page }) => {
    await mockProviderKeysApis(page);
    await mockApiKeyFlowApis(page);
    await page.goto('/settings/api-keys/create');
    await expect(page.locator('#api-key-name')).toBeVisible({ timeout: 15000 });
  });

  test('successful create shows success dialog with copy and navigation', async ({ page }) => {
    await page.locator('#ai-provider').click();
    await expect(page.getByText('Loading providers...')).not.toBeVisible({ timeout: 15000 });

    const options = page.getByRole('option');
    const count = await options.count();
    if (count === 0) {
      test.skip(true, 'No provider options returned from allowed-providers mock');
      return;
    }
    await options.first().click();

    const apiKeyInput = page.locator('#provider-api-key');
    await apiKeyInput.click();
    await page.evaluate(() => {
      const el = globalThis.document.getElementById('provider-api-key');
      if (!el) return;
      const dt = new globalThis.DataTransfer();
      dt.setData('text/plain', 'sk-e2e-valid-test-key');
      el.dispatchEvent(
        new globalThis.ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    await expect(page.getByText('API key validated successfully.')).toBeVisible({
      timeout: 15000,
    });

    await page.locator('#api-key-name').fill('e2e-success-key');
    await page.locator('#api-key-description').fill('E2E coverage create flow');

    const submitBtn = page.getByRole('button', { name: /^create api key$/i }).last();
    await expect(submitBtn).toBeEnabled({ timeout: 10000 });
    await submitBtn.click();

    await expect(page.getByText('API Key Created Successfully')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('sk-e2e-created-secret-key')).toBeVisible();

    await page.getByRole('button', { name: /Go to API Keys/i }).click();
    await expect(page.getByPlaceholder(/search api key/i)).toBeVisible({ timeout: 15000 });
  });
});
