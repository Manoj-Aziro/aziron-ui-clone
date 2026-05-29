#!/usr/bin/env node
import { spawnSync } from 'child_process';
import process from 'node:process';

// Step 1: Clear previous coverage artifacts before running tests.
spawnSync('node', ['scripts/coverage-clean.js'], { stdio: 'inherit', shell: true });

// Step 2: Run Playwright E2E tests with coverage collection enabled.
// E2E_FRESH_SERVER=true tells playwright.config.js to start a fresh Vite server
// (reuseExistingServer: false) so VITE_E2E_COVERAGE=true is baked into the server.
const testResult = spawnSync('npx', ['playwright', 'test'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, VITE_E2E_COVERAGE: 'true', E2E_FRESH_SERVER: 'true' },
});

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
const normalizeResult = spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });

// Step 4: Generate the final coverage report from collected data.
const reportResult = spawnSync('npm', ['run', 'coverage:report'], { stdio: 'inherit', shell: true });

// Step 5: Exit non-zero if any step failed (test failures take priority over reporting failures).
const reportFailed = (normalizeResult.status ?? 1) !== 0 || (reportResult.status ?? 1) !== 0;
process.exit(testResult.status ?? (reportFailed ? 1 : 0));
