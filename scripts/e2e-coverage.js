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

// Pre-flight: coverage requires a fresh Vite server instrumented with Istanbul.
// If port 3000 is busy (dev server already running), Playwright cannot start a
// fresh instrumented server on the same port — stop `npm run dev` first.
const portBusy = await checkPort(3000);
if (portBusy) {
  console.error(
    '\n[e2e-coverage] Port 3000 is already in use.\n' +
    '  Coverage collection requires Playwright to start a fresh Vite server with\n' +
    '  VITE_E2E_COVERAGE=true. Stop your local `npm run dev` (Ctrl+C) and re-run\n' +
    '  `npm run test:e2e:coverage`.\n'
  );
  process.exit(1);
}

// Step 1: Clear previous coverage artifacts before running tests.
spawnSync('node', ['scripts/coverage-clean.js'], { stdio: 'inherit', shell: true });

// Step 2: Run Playwright E2E tests with coverage collection enabled.
// E2E_FRESH_SERVER=true forces playwright.config.js to set reuseExistingServer:false
// so a new server is booted with VITE_E2E_COVERAGE=true in its environment — that
// is what vite-plugin-istanbul checks to enable bundle instrumentation.
const testResult = spawnSync('npx', ['playwright', 'test'], {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    VITE_E2E_COVERAGE: 'true',
    E2E_FRESH_SERVER: 'true',
  },
});

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
const normalizeResult = spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });

// Step 4: Generate the final coverage report from collected data.
const reportResult = spawnSync('npm', ['run', 'coverage:report'], { stdio: 'inherit', shell: true });

// Step 5: Exit non-zero if any step failed (test failures take priority over reporting failures).
const reportFailed = (normalizeResult.status ?? 1) !== 0 || (reportResult.status ?? 1) !== 0;
process.exit(testResult.status ?? (reportFailed ? 1 : 0));
