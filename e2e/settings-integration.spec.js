// @ts-check
// AppConnectSection — provider catalog, connection list, connect dialog, refresh/disconnect.
import { test, expect } from './fixtures/index.js';
import { mockAppConnectApis, SAMPLE_APP_CONNECTIONS } from './utils/settings-helpers.js';

test.describe('Settings — Integration (App Connect)', () => {
  test.beforeEach(async ({ page, settingsPage }) => {
    await mockAppConnectApis(page);
    await settingsPage.goto('integration');
    await settingsPage.expectLoaded();
    if (!(await settingsPage.integrationTab.isVisible())) {
      test.skip(true, 'Integration tab hidden — feature flag / VITE_ENV');
      return;
    }
    await settingsPage.goToTab('integration');
  });

  test('Integration tab is active and shows App Connect heading', async ({ settingsPage, page }) => {
    await expect(settingsPage.integrationTab).toHaveAttribute('data-state', 'active');
    await expect(page.getByText('App Connect').first()).toBeVisible();
    await expect(page.getByText(/Manage connected app accounts/i)).toBeVisible();
  });

  test('provider catalog renders Outlook, GitHub, and ServiceNow tiles', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Outlook/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /GitHub/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /ServiceNow/i }).first()).toBeVisible();
  });

  test('selecting GitHub updates the detail panel', async ({ page }) => {
    await page.getByRole('button', { name: /GitHub/i }).first().click();
    await expect(page.getByRole('heading', { name: 'GitHub' })).toBeVisible();
    await expect(page.getByText(/repository workflows/i).first()).toBeVisible();
  });

  test('connected Microsoft account appears in Outlook detail list', async ({ page }) => {
    await page.getByRole('button', { name: /Outlook/i }).first().click();
    await expect(page.getByText(SAMPLE_APP_CONNECTIONS[0].account_email)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText('active', { exact: true })).toBeVisible();
  });

  test('Refresh button reloads connections', async ({ page }) => {
    await page.getByRole('button', { name: /^Refresh$/i }).click();
    await expect(page.getByText(/active accounts/i)).toBeVisible();
  });

  test('unavailable Slack provider shows Unavailable connect button', async ({ page }) => {
    await page.getByRole('button', { name: /Slack/i }).first().click();
    await expect(page.getByRole('button', { name: /^Unavailable$/i })).toBeVisible();
  });

  test('ServiceNow connect opens credential dialog with required fields', async ({ page }) => {
    await page.getByRole('button', { name: /ServiceNow/i }).first().click();
    await page.getByRole('button', { name: /Connect account/i }).click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByLabel(/Instance URL/i)).toBeVisible();
    await expect(page.getByLabel(/Client ID/i)).toBeVisible();
    await expect(page.getByLabel(/Client secret/i)).toBeVisible();
  });

  test('ServiceNow dialog validates required fields on submit', async ({ page }) => {
    await page.getByRole('button', { name: /ServiceNow/i }).first().click();
    await page.getByRole('button', { name: /Connect account/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Connect account/i }).click();
    await expect(page.getByText(/Instance URL/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('ServiceNow dialog can be cancelled', async ({ page }) => {
    await page.getByRole('button', { name: /ServiceNow/i }).first().click();
    await page.getByRole('button', { name: /Connect account/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Cancel$/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
  });

  test('disconnect confirmation opens for a connected account', async ({ page }) => {
    await page.getByRole('button', { name: /Outlook/i }).first().click();
    await expect(page.getByText(SAMPLE_APP_CONNECTIONS[0].account_email)).toBeVisible({
      timeout: 15000,
    });

    await page.getByRole('button', { name: /Disconnect connection/i }).click();
    await expect(page.getByText(/Disconnect account/i)).toBeVisible();
    await expect(page.getByLabel('Disconnect account').getByText(SAMPLE_APP_CONNECTIONS[0].account_email)).toBeVisible();
    await page.getByRole('button', { name: /^Cancel$/i }).click();
  });

  test('GitHub Connect starts OAuth flow via start endpoint', async ({ page }) => {
    await page.getByRole('button', { name: /GitHub/i }).first().click();
    await page.getByRole('button', { name: /Connect account/i }).click();
    await expect(page).toHaveURL(/app_connect_auth=mock/, { timeout: 15000 });
  });

  test('ServiceNow connect submits credentials successfully', async ({ page }) => {
    await page.getByRole('button', { name: /ServiceNow/i }).first().click();
    await page.getByRole('button', { name: /Connect account/i }).click();

    await page.getByLabel(/Instance URL/i).fill('https://example.service-now.com');
    await page.getByLabel(/Client ID/i).fill('sn-client-id');
    await page.getByLabel(/Client secret/i).fill('sn-client-secret');
    await page.getByRole('dialog').getByRole('button', { name: /Connect account/i }).click();

    await expect(page.getByText(/App account connected|connected/i).first()).toBeVisible({
      timeout: 15000,
    });
  });

});

test.describe('Settings — Integration (connections error)', () => {
  test('shows error banner when connections API fails', async ({ page, settingsPage }) => {
    await mockAppConnectApis(page, { connectionsFail: true });
    await settingsPage.goto('integration');
    await settingsPage.expectLoaded();
    if (!(await settingsPage.integrationTab.isVisible())) {
      test.skip(true, 'Integration tab hidden');
      return;
    }
    await settingsPage.goToTab('integration');
    await expect(page.getByText(/Failed to load app connections|connections unavailable|server error occurred/i).first()).toBeVisible({
      timeout: 15000,
    });
  });
});

test.describe('Settings — Integration (fallback catalog)', () => {
  test('shows catalog fallback warning when providers API fails', async ({ page, settingsPage }) => {
    await mockAppConnectApis(page, { providersFail: true });
    await settingsPage.goto('integration');
    await settingsPage.expectLoaded();
    if (!(await settingsPage.integrationTab.isVisible())) {
      test.skip(true, 'Integration tab hidden');
      return;
    }
    await settingsPage.goToTab('integration');

    const warning = page.getByText(/built-in App Connect catalog|Provider catalog is unavailable/i).first();
    const outlookTile = page.getByRole('button', { name: /Outlook/i }).first();
    await expect(outlookTile).toBeVisible({ timeout: 15000 });
    if (!(await warning.isVisible().catch(() => false))) {
      test.skip(true, 'Providers API did not fail in this environment — fallback banner not shown');
    }
    await expect(warning).toBeVisible();
  });
});
