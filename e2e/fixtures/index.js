// @ts-check
import { test as base } from '@playwright/test';

/**
 * Extended test fixture that provides typed page objects.
 * Import `test` and `expect` from this file instead of @playwright/test
 * in any spec that needs pre-built page objects.
 *
 * Auth state (storageState) is applied at the project level in playwright.config.js —
 * every test using the `chromium` project is already authenticated before the
 * first line of the test runs.
 */
export const test = base.extend({});

export { expect } from '@playwright/test';
