#!/usr/bin/env node
import { spawnSync } from 'child_process';
import console from 'node:console';
import { createConnection, createServer } from 'node:net';
import process from 'node:process';

// vite-plugin-istanbul only instruments the bundle when VITE_E2E_COVERAGE=true is
// set at Vite startup, so coverage requires Playwright to boot a *fresh* instrumented
// Vite server (see E2E_FRESH_SERVER below). That server needs a port nothing else is
// listening on.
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

// Ask the kernel for an unused port (listen on 0 → it assigns a free one).
async function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Pick the port for the instrumented coverage server. Default 3000 (matches the dev
// server), but if it's busy — your own `npm run dev`, or on a shared machine another
// user's server — fall back to an OS-assigned free port so coverage still runs end to
// end instead of dead-ending. The chosen port is propagated to Playwright and Vite via
// E2E_PORT below.
let coveragePort = Number(process.env.E2E_PORT) || 3000;
if (await checkPort(coveragePort)) {
  const freePort = await findFreePort();
  console.warn(
    `\n[e2e-coverage] Port ${coveragePort} is in use; starting the instrumented ` +
    `coverage server on free port ${freePort} instead.\n`
  );
  coveragePort = freePort;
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
    E2E_PORT: String(coveragePort),
  },
});

if ((testResult.status ?? 1) !== 0) {
  process.exit(testResult.status ?? 1);
}

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
const normalizeResult = spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });

// Step 4: Generate the final coverage report from collected data.
const reportResult = spawnSync('npm', ['run', 'coverage:report'], { stdio: 'inherit', shell: true });

// Step 5: Exit non-zero if any step failed (test failures take priority over reporting failures).
const reportFailed = (normalizeResult.status ?? 1) !== 0 || (reportResult.status ?? 1) !== 0;
process.exit(testResult.status ?? (reportFailed ? 1 : 0));
