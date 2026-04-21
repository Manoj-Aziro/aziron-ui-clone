// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class LoginPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.usernameInput = page.getByLabel('Email address');
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.signInButton = page.getByRole('button', { name: 'Sign In' });
    this.microsoftButton = page.getByRole('button', { name: 'Continue with Microsoft' });
    this.formError = page.locator('.text-destructive').first();
  }

  async goto() {
    await this.page.goto('/login');
  }

  /**
   * @param {string} username
   * @param {string} password
   */
  async login(username, password) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }

  async expectVisible() {
    await expect(this.page.getByText('Sign in to Aziron').first()).toBeVisible();
  }

  /** @param {string} message */
  async expectFormError(message) {
    await expect(this.formError).toContainText(message);
  }
}
