// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class SettingsPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByTestId('settings-heading');
    this.accountTab = page.getByRole('tab', { name: 'Account' });
    this.appearanceTab = page.getByRole('tab', { name: 'Appearance' });
    this.notificationTab = page.getByRole('tab', { name: /Notification/i });
    this.apiKeysTab = page.getByRole('tab', { name: 'API Keys' });
    this.integrationTab = page.getByRole('tab', { name: 'Integration' });
    this.supportTab = page.getByRole('tab', { name: 'Support' });
    this.lightThemeButton = page.getByRole('button', { name: 'Light' });
    this.darkThemeButton = page.getByRole('button', { name: 'Dark' });
    this.systemThemeButton = page.getByRole('button', { name: 'System' });
  }

  /** @param {string} [tab] */
  async goto(tab = 'appearance') {
    await this.page.goto(`/settings/${tab}`);
    await this.page.waitForLoadState('domcontentloaded');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/settings/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  /** @param {'account' | 'appearance' | 'notification' | 'apiKeys' | 'integration' | 'support'} tab */
  async goToTab(tab) {
    const tabMap = {
      account: this.accountTab,
      appearance: this.appearanceTab,
      notification: this.notificationTab,
      apiKeys: this.apiKeysTab,
      integration: this.integrationTab,
      support: this.supportTab,
    };
    await tabMap[tab].click();
  }

  /** @param {string} colorId */
  themeColorButton(colorId) {
    return this.page.locator(`button[type="button"]`).filter({
      has: this.page.locator(`span[style*="${this.colorSwatch(colorId)}"]`),
    });
  }

  /** @param {string} colorId */
  colorSwatch(colorId) {
    const swatches = {
      default: '#2563EB',
      graphite: '#606060',
      orange: '#F59E0B',
      amethyst: '#8A79AB',
    };
    return swatches[colorId] ?? swatches.default;
  }
}
