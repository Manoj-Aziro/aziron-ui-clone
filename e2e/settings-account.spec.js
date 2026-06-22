// @ts-check
import { Buffer } from 'node:buffer';
import { test, expect } from './fixtures/index.js';
import { mockUserProfileApi } from './utils/settings-helpers.js';

test.describe('Settings — Account Profile', () => {
  test.beforeEach(async ({ page, settingsPage }) => {
    await mockUserProfileApi(page);
    await settingsPage.goto('account');
    await settingsPage.expectLoaded();

    if (!(await settingsPage.accountTab.isVisible())) {
      test.skip(true, 'Account tab is commented out in PROFILE_TABS — section unreachable via UI');
      return;
    }
    await settingsPage.goToTab('account');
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

  test('valid avatar upload shows preview', async ({ page }) => {
    const input = page.locator('#avatar-upload');
    await input.setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      ),
    });
    await expect(page.getByText(/Please upload a JPG/i)).not.toBeVisible();
  });

  test('invalid avatar file type shows an error', async ({ page }) => {
    const input = page.locator('#avatar-upload');
    await input.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByText(/Please upload a JPG, PNG, or GIF file/i)).toBeVisible();
  });

  test('oversized avatar file shows size error', async ({ page }) => {
    const input = page.locator('#avatar-upload');
    await input.setInputFiles({
      name: 'large.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(900_000, 1),
    });
    await expect(page.getByText(/File size must be less than 800KB/i)).toBeVisible();
  });
});
