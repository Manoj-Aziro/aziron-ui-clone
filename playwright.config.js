// @ts-check
import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from 'vite';
import process from 'node:process';

// Use Vite's dotenv parser (handles quotes, comments, export prefix, etc.).
// Empty prefix = load all variables, not just VITE_* ones.
// Shell / CI variables already in process.env are not overwritten.
const fileEnv = loadEnv('test', process.cwd(), '');
for (const [key, value] of Object.entries(fileEnv)) {
  if (!(key in process.env)) process.env[key] = value;
}

// i7-1355U: 12 logical CPUs. 4 workers runs 4 browsers in parallel while leaving
// 8 threads free for the dev/preview server, OS, and IDE — no resource contention.
// Raise to 6 if you switch webServer to `npm run preview` (static serving is much lighter).
const LOCAL_WORKERS = 4;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true, // all 212 tests run in parallel, not file-by-file
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : LOCAL_WORKERS,
  reporter: 'html',
  timeout: 30000,
  expect: { timeout: 10000 },

  use: {
    baseURL: 'http://localhost:3000',
    trace: process.env.CI ? 'on-first-retry' : 'off', // retries:0 → trace would never fire anyway
    screenshot: 'only-on-failure',
    video: 'off', // saves ~50 MB/test and removes encoding overhead
    actionTimeout: 15000,
  },

  projects: [
    // Saves auth state once before all authenticated tests run
    {
      name: 'setup',
      testMatch: /global-setup\.js/,
    },

    // Authenticated tests — reuse saved session
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
      dependencies: ['setup'],
      testIgnore: /auth\.spec\.js/,
    },

    // Unauthenticated tests (login page, redirect guards)
    {
      name: 'chromium-unauth',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /auth\.spec\.js/,
    },
  ],

  webServer: {
    command: 'npm run dev', // switch to 'npm run preview' after `npm run build` for faster serving
    url: 'http://localhost:3000',
    // Coverage runs must start a fresh server so VITE_E2E_COVERAGE=true is inherited
    // from the parent process. Reusing a running uninstrumented server silently
    // produces zero coverage — window.__coverage__ is undefined in every test.
    // Stop any running 'npm run dev' before running coverage commands.
    reuseExistingServer: process.env.VITE_E2E_COVERAGE !== 'true',
  },
});
