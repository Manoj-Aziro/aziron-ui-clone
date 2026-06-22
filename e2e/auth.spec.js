// @ts-check
import { test, expect } from './fixtures/index.js';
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
    await expect(page.getByTestId('username-error')).toBeVisible();
    await expect(page.getByTestId('password-error')).toBeVisible();
  });

  test('invalid credentials shows error message', async ({ page }) => {
    // This test validates the UI's 401 error-handling path (login-form-error renders).
    // A targeted route intercept is necessary here: the dev backend accepts arbitrary
    // credentials, so there is no real credential pair that reliably returns 401.
    await page.route('**/api/v1/auth/login', (route) => {
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Invalid credentials' }),
      });
    });
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login('invalid_user_e2e', 'WrongPassword999');
    await expect(loginPage.formError).toBeVisible({ timeout: 10000 });
  });

  // Successful login redirect is covered by global-setup.js (runs once before all tests).
  // Running it again here causes concurrent session creation errors on this backend.

  test('unauthenticated visit to /auth/callback redirects to /login', async ({ page }) => {
    // AuthCallbackRedirect: if not authenticated → Navigate to /login
    await page.goto('/auth/callback');
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });
});
