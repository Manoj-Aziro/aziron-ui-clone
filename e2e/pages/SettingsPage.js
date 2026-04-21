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
    this.notificationTab = page.getByRole('tab', { name: 'Notification' });
    this.apiKeysTab = page.getByRole('tab', { name: 'API Keys' });
    this.supportTab = page.getByRole('tab', { name: 'Support' });
    this.lightThemeButton = page.getByRole('button', { name: 'Light' });
    this.darkThemeButton = page.getByRole('button', { name: 'Dark' });
    this.systemThemeButton = page.getByRole('button', { name: 'System' });
  }

  /** @param {string} [tab] */
  async goto(tab = 'account') {
    await this.page.goto(`/settings/${tab}/-/-`);
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/settings/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  /** @param {'account' | 'appearance' | 'notification' | 'apiKeys' | 'support'} tab */
  async goToTab(tab) {
    const tabMap = {
      account: this.accountTab,
      appearance: this.appearanceTab,
      notification: this.notificationTab,
      apiKeys: this.apiKeysTab,
      support: this.supportTab,
    };
    await tabMap[tab].click();
  }
}
