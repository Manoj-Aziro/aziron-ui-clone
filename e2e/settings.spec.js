// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Settings', () => {
  test('page loads with heading', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.expectLoaded();
  });

  test('Appearance tab is active by default', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.expectLoaded();
    await expect(settingsPage.appearanceTab).toHaveAttribute('data-state', 'active');
  });

  test('Appearance tab is navigable', async ({ settingsPage }) => {
    await settingsPage.goto('api-keys');
    await settingsPage.expectLoaded();
    await settingsPage.goToTab('appearance');
    await expect(settingsPage.appearanceTab).toHaveAttribute('data-state', 'active');
  });

  test('Appearance tab shows theme options', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.goToTab('appearance');
    await expect(settingsPage.lightThemeButton).toBeVisible();
    await expect(settingsPage.darkThemeButton).toBeVisible();
    await expect(settingsPage.systemThemeButton).toBeVisible();
  });

  test('Notification tab is navigable', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.expectLoaded();
    if (!(await settingsPage.notificationTab.isVisible())) {
      test.skip(true, 'Notification tab not rendered — VITE_ENABLE_NOTIFICATION_SYSTEM is disabled');
      return;
    }
    await settingsPage.goToTab('notification');
    await expect(settingsPage.notificationTab).toHaveAttribute('data-state', 'active');
  });

  test('Integration tab is navigable', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.expectLoaded();
    if (!(await settingsPage.integrationTab.isVisible())) {
      test.skip(true, 'Integration tab hidden — feature flag / VITE_ENV');
      return;
    }
    await settingsPage.goToTab('integration');
    await expect(settingsPage.integrationTab).toHaveAttribute('data-state', 'active');
  });

  test('API Keys tab is navigable', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.expectLoaded();
    if (!(await settingsPage.apiKeysTab.isVisible())) {
      test.skip(true, 'API Keys tab hidden — VITE_ENV');
      return;
    }
    await settingsPage.goToTab('apiKeys');
    await expect(settingsPage.apiKeysTab).toHaveAttribute('data-state', 'active');
  });

  test('Support tab is navigable', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.goToTab('support');
    await expect(settingsPage.supportTab).toHaveAttribute('data-state', 'active');
  });

  test('Support tab shows documentation card', async ({ settingsPage, page }) => {
    await settingsPage.goto();
    await settingsPage.goToTab('support');
    await expect(page.getByText('Documentation').first()).toBeVisible();
  });

  test('Account tab is navigable when enabled', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.expectLoaded();
    if (!(await settingsPage.accountTab.isVisible())) {
      test.skip(true, 'Account tab is commented out in PROFILE_TABS');
      return;
    }
    await settingsPage.goToTab('account');
    await expect(settingsPage.accountTab).toHaveAttribute('data-state', 'active');
  });
});

test.describe('Settings Appearance', () => {
  test('Dark theme applies dark class to html element', async ({ settingsPage, page }) => {
    await settingsPage.goto();
    await settingsPage.goToTab('appearance');
    await settingsPage.darkThemeButton.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('Light theme removes dark class from html element', async ({ settingsPage, page }) => {
    await settingsPage.goto();
    await settingsPage.goToTab('appearance');
    await settingsPage.darkThemeButton.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await settingsPage.lightThemeButton.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('theme buttons have accessible labels', async ({ settingsPage }) => {
    await settingsPage.goto();
    await settingsPage.goToTab('appearance');
    await expect(settingsPage.lightThemeButton).toHaveAccessibleName(/light/i);
    await expect(settingsPage.darkThemeButton).toHaveAccessibleName(/dark/i);
    await expect(settingsPage.systemThemeButton).toHaveAccessibleName(/system/i);
  });
});
