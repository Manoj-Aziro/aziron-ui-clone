#!/usr/bin/env node
import { spawnSync } from 'child_process';
import console from 'node:console';
import { createConnection } from 'node:net';
import process from 'node:process';

// Pre-flight: make sure port 3000 is free.
// vite-plugin-istanbul only instruments the bundle when VITE_E2E_COVERAGE=true is
// set at Vite startup. If a dev server is already running on port 3000, Playwright
// cannot start a fresh instrumented server on the same port, so coverage collection
// would silently produce nothing. Detect early and tell the user how to recover.
async function checkPort(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

// VITE_E2E_COVERAGE=true is now set in .env so every dev server is instrumented.
// If port 3000 is already in use the tests will run against the existing instrumented
// server — no need to block the run. Warn only if the server may be stale (started
// before VITE_E2E_COVERAGE was added to .env).
const portBusy = await checkPort(3000);
if (portBusy) {
  console.warn(
    '\n[e2e-coverage] Port 3000 is already in use — reusing the existing dev server.\n' +
    '  Make sure it was started AFTER VITE_E2E_COVERAGE=true was added to .env.\n' +
    '  If .nyc_output is not written, restart the dev server and re-run.\n'
  );
}

// Step 1: Clear previous coverage artifacts before running tests.
spawnSync('node', ['scripts/coverage-clean.js'], { stdio: 'inherit', shell: true });

// Step 2: Run Playwright E2E tests.
// VITE_E2E_COVERAGE=true is already in .env so the dev server is always instrumented.
// Playwright reuses the existing server locally (reuseExistingServer: !CI in
// playwright.config.js), or starts a fresh one in CI where no server is pre-running.
const testResult = spawnSync('npx', ['playwright', 'test'], {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    VITE_E2E_COVERAGE: 'true',
  },
});

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
const normalizeResult = spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });

// Step 4: Generate the final coverage report from collected data.
const reportResult = spawnSync('npm', ['run', 'coverage:report'], { stdio: 'inherit', shell: true });

// Step 5: Exit non-zero if any step failed (test failures take priority over reporting failures).
const reportFailed = (normalizeResult.status ?? 1) !== 0 || (reportResult.status ?? 1) !== 0;
process.exit(testResult.status ?? (reportFailed ? 1 : 0));
