// @ts-check
import { test, expect } from './fixtures/index.js';

// Note: AccountSection.jsx renders read-only account details only.
// The editable name/email/save fields visible in designs are commented out in the
// current production code — those tests are therefore not implementable yet.

test.describe('Settings — Account Profile', () => {
  test.beforeEach(async ({ settingsPage }) => {
    await settingsPage.goto('account');
    await settingsPage.expectLoaded();
  });

  test('Account tab is active on the account settings page', async ({ settingsPage }) => {
    await expect(settingsPage.accountTab).toHaveAttribute('data-state', 'active');
  });

  test('Account Details section heading is visible', async ({ page }) => {
    await expect(page.getByText('Account Details')).toBeVisible({ timeout: 10000 });
  });

  test('Change Avatar button is visible', async ({ page }) => {
    await expect(page.getByRole('button', { name: /change avatar/i })).toBeVisible({
      timeout: 10000,
    });
  });

  test('Member Since label is visible in account details', async ({ page }) => {
    await expect(page.getByText(/member since/i).first()).toBeVisible({ timeout: 10000 });
  });

  test('account details shows Time Zone and Login Method labels', async ({ page }) => {
    await expect(page.getByText(/time zone/i).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/login method/i).first()).toBeVisible({ timeout: 10000 });
  });
});
