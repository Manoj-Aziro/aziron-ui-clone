// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Batch 4 — Notifications (real e2e, no mocks).
 *
 * Exercises the notification system against the live backend:
 *   - useNotificationStream (mounts with the app layout)
 *   - notificationSlice: fetchNotifications, setActiveTab, selectFilteredNotifications,
 *     selectUnreadCount, markAllRead
 *   - notification panel components (panel / tabs / item / error-state)
 *   - settings notification section (setting/notification-section)
 *
 * The notification bell is feature-gated (isNotificationSystemEnabled); when the feature
 * is off the bell/tab are absent, so every test skips adaptively instead of failing.
 */

const BELL_LABEL = 'Notifications panel';

test.describe('Notifications', () => {
  /**
   * Navigates to an authenticated page, opens the notification panel via the bell,
   * and returns the panel tablist locator. Skips the test if the feature is disabled.
   * @param {import('@playwright/test').Page} page
   */
  async function openPanel(page) {
    await page.goto('/agents');
    await expect(page).toHaveURL(/\/agents/, { timeout: 15000 });

    const bell = page.getByRole('button', { name: BELL_LABEL });
    const bellVisible = await bell
      .waitFor({ state: 'visible', timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    test.skip(
      !bellVisible,
      'Notification bell not present — notification system disabled in this env'
    );

    await bell.click();
    const tablist = page.getByRole('tablist', { name: 'Notification categories' });
    await expect(tablist).toBeVisible({ timeout: 10000 });
    return tablist;
  }

  test('bell opens the notification panel', async ({ page }) => {
    const tablist = await openPanel(page);
    // Opening the panel dispatches fetchNotifications and renders the category tabs.
    await expect(tablist).toBeVisible();
  });

  test('panel shows the category tabs', async ({ page }) => {
    await openPanel(page);
    // NOTIFICATION_TABS = All / Approvals / Security (Unread is a count, not a tab).
    await expect(page.getByRole('tab', { name: 'All' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Approvals' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Security' })).toBeVisible();
  });

  test('switching to the Approvals tab marks it active', async ({ page }) => {
    await openPanel(page);
    const approvalsTab = page.getByRole('tab', { name: 'Approvals' });
    await approvalsTab.click();
    // setActiveTab → selectFilteredNotifications re-filters; the tab reflects selection.
    await expect(approvalsTab).toHaveAttribute('aria-selected', 'true', { timeout: 5000 });
  });

  test('mark all as read does not crash the panel', async ({ page }) => {
    const tablist = await openPanel(page);
    const markAll = page.getByRole('button', { name: 'Mark all as read' });
    const markAllVisible = await markAll.isVisible({ timeout: 3000 }).catch(() => false);
    test.skip(!markAllVisible, 'Mark all as read button not present (no unread notifications)');

    await markAll.click();
    // markAllRead thunk dispatched — the panel stays mounted and interactive.
    await expect(tablist).toBeVisible({ timeout: 5000 });
  });

  test('close button hides the panel', async ({ page }) => {
    const tablist = await openPanel(page);
    await page.getByRole('button', { name: 'Close notifications' }).click();
    await expect(tablist).not.toBeVisible({ timeout: 5000 });
  });

  test('notification settings tab renders the notification section', async ({
    settingsPage,
    page,
  }) => {
    await settingsPage.goto('account');
    await settingsPage.expectLoaded();

    const notificationTab = settingsPage.notificationTab;
    const tabVisible = await notificationTab.isVisible({ timeout: 10000 }).catch(() => false);
    test.skip(!tabVisible, 'Notification settings tab not present — feature disabled in this env');

    await notificationTab.click();
    // The notification settings section (setting/notification-section) renders here.
    await expect(page).toHaveURL(/notification/, { timeout: 5000 });
    await expect(settingsPage.heading).toBeVisible();
  });
});
