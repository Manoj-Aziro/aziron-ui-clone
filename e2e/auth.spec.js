// @ts-check
import { test, expect } from '@playwright/test';
import { LoginPage } from './pages/LoginPage.js';

test.describe('Authentication', () => {
  test('unauthenticated visit to /dashboard redirects to /login', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('unauthenticated visit to /agents redirects to /login', async ({ page }) => {
    await page.goto('/agents');
    await expect(page).toHaveURL(/\/login/);
  });

  test('login page renders required fields and heading', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.expectVisible();
    await expect(loginPage.usernameInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.signInButton).toBeVisible();
    await expect(loginPage.microsoftButton).toBeVisible();
  });

  test('submitting empty form shows validation errors', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.signInButton.click();
    await expect(page.getByText('Username is required')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();
  });

  test('invalid credentials shows error message', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login('invalid_user_xyz', 'wrongpassword123');
    await expect(loginPage.formError).toBeVisible({ timeout: 10000 });
  });

  // Successful login redirect is covered by global-setup.js (runs once before all tests).
  // Running it again here causes concurrent session creation errors on this backend.
});
