#!/usr/bin/env node
import { spawnSync } from 'child_process';
import console from 'node:console';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { loadEnv } from 'vite';

// Load .env before deciding whether to run the authenticated suite or the
// offline probe. Playwright config also loads these vars, but that happens after
// this wrapper has already built the Playwright command.
const fileEnv = loadEnv('test', process.cwd(), '');
for (const [key, value] of Object.entries(fileEnv)) {
  if (!(key in process.env)) process.env[key] = value;
}

const AUTH_STATE_PATH = path.join('e2e', '.auth', 'user.json');
const NYC_OUTPUT_DIR = '.nyc_output';
const COVERAGE_SUMMARY_PATH = path.join('coverage', 'e2e', 'coverage-summary.json');
const COVERAGE_THRESHOLDS = [
  '--statements',
  '80',
  '--branches',
  '80',
  '--functions',
  '80',
  '--lines',
  '80',
];
const OFFLINE_COVERAGE_SPECS = [
  'e2e/e2e-coverage-probe.spec.js',
];

const hasLoginCredentials = () => Boolean(process.env.E2E_USERNAME && process.env.E2E_PASSWORD);
const hasSavedAuth = () => existsSync(AUTH_STATE_PATH);

function writeCoverageAuthState() {
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const authState = {
    token: 'e2e-coverage-synthetic-token',
    refreshToken: null,
    expiresAt,
    user: {
      id: 'e2e-coverage-user',
      email: 'e2e-coverage@aziron.local',
      name: 'E2E Coverage User',
      role: 'admin',
      super_user: true,
      groups: [
        'ar_admin',
        'ar_user',
        'az_pulse_admin',
        'az_ta_admin',
        'az_ta_recruiter',
        'aziron_engineering',
      ],
    },
  };

  mkdirSync(path.dirname(AUTH_STATE_PATH), { recursive: true });
  writeFileSync(
    AUTH_STATE_PATH,
    JSON.stringify(
      {
        cookies: [],
        origins: [
          {
            origin: 'http://localhost:3000',
            localStorage: [
              { name: 'aziron-auth', value: JSON.stringify(authState) },
              { name: 'aziron:left-sidebar-open', value: 'true' },
            ],
          },
        ],
      },
      null,
      2
    )
  );
}

function listCoverageFiles() {
  if (!existsSync(NYC_OUTPUT_DIR)) return [];
  return readdirSync(NYC_OUTPUT_DIR).filter((file) => file.endsWith('.json'));
}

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

const hasCreds = hasLoginCredentials();
const createdSyntheticAuth = !hasCreds && !hasSavedAuth();
if (createdSyntheticAuth) {
  writeCoverageAuthState();
  console.log(
    '[e2e-coverage] E2E_USERNAME/E2E_PASSWORD not set; created a temporary coverage auth state.'
  );
}

// Step 2: Run Playwright E2E tests with coverage collection enabled.
// E2E_FRESH_SERVER=true forces playwright.config.js to set reuseExistingServer:false
// so a new server is booted with VITE_E2E_COVERAGE=true in its environment — that
// is what vite-plugin-istanbul checks to enable bundle instrumentation.
const playwrightArgs = ['playwright', 'test'];
if (!hasCreds) {
  playwrightArgs.push(
    '--no-deps',
    '--project=chromium',
    '--project=canvas-studio',
    '--project=ta-mock',
    '--project=chromium-unauth',
    ...OFFLINE_COVERAGE_SPECS
  );
  console.log(
    '[e2e-coverage] E2E login credentials not found; running the offline browser-side coverage probe without the setup dependency.'
  );
}

const testResult = spawnSync('npx', playwrightArgs, {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    VITE_E2E_COVERAGE: 'true',
    E2E_FRESH_SERVER: 'true',
  },
});

if (createdSyntheticAuth) {
  rmSync(AUTH_STATE_PATH, { force: true });
}

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
const normalizeResult = spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });

const coverageFiles = listCoverageFiles();
if (coverageFiles.length === 0) {
  console.error(
    '\n[e2e-coverage] No Istanbul coverage files were written to .nyc_output.\n' +
      '  Make sure specs import from e2e/fixtures/index.js and that the Vite server\n' +
      '  started with VITE_E2E_COVERAGE=true.\n'
  );
}

// Step 4: Generate the final coverage report from collected data.
const reportResult =
  coverageFiles.length > 0
    ? spawnSync('npm', ['run', 'coverage:report'], { stdio: 'inherit', shell: true })
    : { status: 1 };

if (!existsSync(COVERAGE_SUMMARY_PATH)) {
  console.error(`\n[e2e-coverage] Missing ${COVERAGE_SUMMARY_PATH}.\n`);
}

// Step 5: Enforce the E2E coverage gate.
const checkResult =
  coverageFiles.length > 0
    ? spawnSync('npx', ['nyc', 'check-coverage', ...COVERAGE_THRESHOLDS], {
        stdio: 'inherit',
        shell: true,
      })
    : { status: 1 };

// Step 6: Exit non-zero if any step failed (test failures take priority over reporting failures).
const reportFailed =
  coverageFiles.length === 0 ||
  !existsSync(COVERAGE_SUMMARY_PATH) ||
  (normalizeResult.status ?? 1) !== 0 ||
  (reportResult.status ?? 1) !== 0 ||
  (checkResult.status ?? 1) !== 0;
const testStatus = testResult.status ?? 1;
if (testStatus !== 0) {
  process.exit(testStatus);
}
process.exit(reportFailed ? 1 : 0);
