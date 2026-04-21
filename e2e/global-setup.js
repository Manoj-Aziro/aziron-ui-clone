// @ts-check
import { test as setup, expect } from '@playwright/test';
import path from 'path';
import process from 'node:process';

const AUTH_FILE = path.join(import.meta.dirname, '.auth/user.json');

/**
 * Runs once before all authenticated tests.
 * Credentials are read from environment variables:
 *   E2E_USERNAME — the login username
 *   E2E_PASSWORD — the login password
 *
 * Set them before running tests:
 *   $env:E2E_USERNAME="your_username"; $env:E2E_PASSWORD="your_password"   (PowerShell)
 *   export E2E_USERNAME=your_username E2E_PASSWORD=your_password           (bash)
 */
setup('authenticate', async ({ page }) => {
  const username = process.env.E2E_USERNAME;
  const password = process.env.E2E_PASSWORD;

  if (!username || !password) {
    throw new Error(
      'E2E_USERNAME and E2E_PASSWORD environment variables must be set before running e2e tests.'
    );
  }

  await page.goto('/login');

  await page.getByLabel('Email address').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

  await page.context().storageState({ path: AUTH_FILE });
});
