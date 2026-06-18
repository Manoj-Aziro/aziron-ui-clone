// @ts-check
// AppearanceSection + LanguageSelector — theme colors/modes and language preference.
import { test, expect } from './fixtures/index.js';

test.describe('Settings — Appearance', () => {
  test.beforeEach(async ({ settingsPage }) => {
    await settingsPage.goto('appearance');
    await settingsPage.expectLoaded();
    await expect(settingsPage.appearanceTab).toHaveAttribute('data-state', 'active');
  });

  test('shows theme color and theme mode sections', async ({ page }) => {
    await expect(page.getByText('Theme Color')).toBeVisible();
    await expect(page.getByText('Theme Mode')).toBeVisible();
  });

  test('selecting Graphite theme color updates stored theme preference', async ({ page }) => {
    const colorButtons = page.getByText('Theme Color').locator('..').locator('button');
    await colorButtons.nth(1).click();
    await expect
      .poll(async () => page.evaluate(() => globalThis.localStorage.getItem('aziron-ui-theme')))
      .toMatch(/graphite/);
  });

  test('selecting Orange theme color updates stored theme preference', async ({ page }) => {
    const colorButtons = page.getByText('Theme Color').locator('..').locator('button');
    await colorButtons.nth(2).click();
    await expect
      .poll(async () => page.evaluate(() => globalThis.localStorage.getItem('aziron-ui-theme')))
      .toMatch(/orange/);
  });

  test('selecting Amethyst theme color updates stored theme preference', async ({ page }) => {
    const colorButtons = page.getByText('Theme Color').locator('..').locator('button');
    await colorButtons.nth(3).click();
    await expect
      .poll(async () => page.evaluate(() => globalThis.localStorage.getItem('aziron-ui-theme')))
      .toMatch(/amethyst/);
  });

  test('System theme mode applies system preference', async ({ settingsPage, page }) => {
    await settingsPage.systemThemeButton.click();
    await expect(page.locator('html')).toHaveClass(/light|dark/);
  });

  test('Language selector renders and switches to Japanese', async ({ page }) => {
    const languageHeading = page.getByText(/language/i).first();
    if (!(await languageHeading.isVisible())) {
      test.skip(true, 'Language selector hidden — VITE_ENV matches prod or selector disabled');
      return;
    }

    await expect(page.getByText('English')).toBeVisible();
    await page.locator('label[for="ja"]').click();
    await expect(page.getByTestId('settings-heading')).toHaveText('設定', { timeout: 10000 });
  });

  test('SettingsTabList renders heading and description', async ({ page }) => {
    await expect(page.getByTestId('settings-heading')).toHaveText('Settings');
    await expect(page.getByText('Manage your preferences')).toBeVisible();
  });
});
