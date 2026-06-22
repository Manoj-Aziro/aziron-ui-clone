// @ts-check
import { test as setup, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { existsSync, readFileSync } from 'fs';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

const AUTH_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '.auth/user.json');

/**
 * Returns true when the saved auth file exists AND the stored access token
 * has at least 5 minutes of validity remaining.
 */
function isSavedSessionValid() {
  if (!existsSync(AUTH_FILE)) return false;
  try {
    const { origins = [] } = JSON.parse(readFileSync(AUTH_FILE, 'utf-8'));
    for (const { localStorage = [] } of origins) {
      for (const { name, value } of localStorage) {
        if (name === 'aziron-auth') {
          // Auth is persisted flat: { token, refreshToken, expiresAt, user }
          const authData = JSON.parse(value);
          if (!authData.token) return false; // no token — must re-authenticate
          const expiresAt = authData.expiresAt;
          if (!expiresAt) return true; // token present but no expiry — assume valid
          // Require at least 5 minutes left so mid-run expiry is unlikely
          return new Date(expiresAt).getTime() > Date.now() + 5 * 60 * 1000;
        }
      }
    }
    return false; // aziron-auth key absent — no token, force re-login
  } catch {
    return false; // corrupt file — force re-login
  }
}

/**
 * Runs once before all authenticated tests.
 * Credentials are read from environment variables:
 *   E2E_USERNAME — the login username
 *   E2E_PASSWORD — the login password
 *
 * Set them before running tests:
 *   $env:E2E_USERNAME="your_username"; $env:E2E_PASSWORD="your_password"   (PowerShell)
 *   export E2E_USERNAME=your_username E2E_PASSWORD=your_password           (bash)
 *
 * Re-authentication is skipped when a saved session exists and is not expired.
 */
setup('authenticate', async ({ page, request }) => {
  // Reuse existing session only when the stored token still has plenty of life left
  // AND the backend actually accepts it. A timestamp-valid token can still be rejected
  // if the backend restarted with a new signing key or invalidated the session.
  if (isSavedSessionValid()) {
    const token = readAuthToken();
    if (token) {
      const probe = await request
        .get(`${BACKEND_BASE_URL}/api/v1/agents?limit=1`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .catch(() => null);
      if (probe?.ok()) return; // backend accepted the token — skip re-login
      // Backend rejected the token (401/network error) — fall through to re-authenticate
    }
  }

  const username = process.env.E2E_USERNAME;
  const password = process.env.E2E_PASSWORD;

  if (!username || !password) {
    throw new Error(
      'E2E_USERNAME and E2E_PASSWORD environment variables must be set before running e2e tests.'
    );
  }

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await expect(page.getByLabel('Email address')).toBeVisible({ timeout: 15000 });

  await page.getByLabel('Email address').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

  await page.context().storageState({ path: AUTH_FILE });
});
