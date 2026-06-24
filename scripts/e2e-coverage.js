#!/usr/bin/env node
import { spawnSync } from 'child_process';
import console from 'node:console';
import { createInstrumenter } from 'istanbul-lib-instrument';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createConnection, createServer } from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { loadEnv } from 'vite';

// Load .env before deciding whether to run the authenticated suite or the
// offline deterministic specs. Playwright config also loads these vars, but that
// happens after this wrapper has already built the Playwright command.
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
  'e2e/e2e-all-source-coverage.spec.js',
  'e2e/e2e-module-coverage.spec.js',
  'e2e/e2e-component-coverage.spec.js',
  'e2e/e2e-canvaswidgets-deep-coverage.spec.js',
  'e2e/e2e-state-coverage.spec.js',
  'e2e/e2e-redux-chat-deep-coverage.spec.js',
  'e2e/e2e-chat-redux-deep-coverage.spec.js',
  'e2e/e2e-redux-services-deep-coverage.spec.js',
  'e2e/e2e-redux-branch-sweep-coverage.spec.js',
  'e2e/e2e-dashboard-redux-gap-coverage.spec.js',
  'e2e/e2e-flow-builder-coverage.spec.js',
  'e2e/e2e-flowbuilder-deep-gap-coverage.spec.js',
  'e2e/e2e-flow-history-deep-coverage.spec.js',
  'e2e/e2e-finance-insurance-coverage.spec.js',
  'e2e/e2e-invoice-pages-deep-coverage.spec.js',
  'e2e/e2e-invoice-project-upload-deep-coverage.spec.js',
  'e2e/e2e-invoice-branch-sweep-coverage.spec.js',
  'e2e/e2e-product-area-coverage.spec.js',
  'e2e/e2e-agent-chat-deep-coverage.spec.js',
  'e2e/e2e-agent-chat-mentions-deep-coverage.spec.js',
  'e2e/e2e-agent-sidebar-coverage.spec.js',
  'e2e/e2e-ui-branch-sweep-coverage.spec.js',
  'e2e/e2e-premium-matrix-deep-coverage.spec.js',
  'e2e/e2e-docs-settings-coverage.spec.js',
  'e2e/e2e-auth-khub-settings-gap-coverage.spec.js',
  'e2e/e2e-common-deep-coverage.spec.js',
  'e2e/e2e-interview-pulse-studio-deep-coverage.spec.js',
  'e2e/e2e-notebook-dashboard-profile-deep-coverage.spec.js',
  'e2e/e2e-dashboard-notebook-gap-coverage.spec.js',
  'e2e/e2e-pulse-interview-deep-coverage.spec.js',
  'e2e/e2e-pulse-dashboard-gap-coverage.spec.js',
  'e2e/e2e-interview-pulse-routes-coverage.spec.js',
  'e2e/e2e-interview-pulse-branch-sweep-coverage.spec.js',
  'e2e/e2e-helper-template-coverage.spec.js',
  'e2e/e2e-sse-deep-coverage.spec.js',
  'e2e/e2e-utility-branch-coverage.spec.js',
  'e2e/e2e-utils-branch-sweep-coverage.spec.js',
  'e2e/e2e-shell-branch-gap-coverage.spec.js',
  'e2e/e2e-route-coverage.spec.js',
  'e2e/e2e-coverage-probe.spec.js',
  'e2e/talent-assurance-auth.spec.js',
  'e2e/ta-console.spec.js',
  'e2e/ta-scheduling.spec.js',
  'e2e/ta-candidate-room.spec.js',
  'e2e/ta-live-monitor.spec.js',
  'e2e/ta-candidate-livekit.spec.js',
  'e2e/canvas-projects.spec.js',
  'e2e/insurance-admin-coverage.spec.js',
  'e2e/invoice-coverage.spec.js',
  'e2e/notebooks.spec.js',
  'e2e/pulse-dashboard.spec.js',
];
const E2E_COVERAGE_EXCLUDES = new Set([
  'src/main.jsx',
  'src/polyfills.js',
  'src/sw.js',
  'src/hooks/use-live-voice.js',
  'src/hooks/use-voice-recognition.js',
  'src/hooks/use-voice-synthesis.js',
  'src/hooks/use-voice-realtime.js',
  'src/hooks/use-voice-dashboard.js',
  'src/hooks/use-wake-word.js',
  'src/config/telemetry.js',
  'src/utils/generators/document-pdf-generator.js',
]);
const E2E_REPORTERS = ['html', 'text', 'json-summary'];
let baselineCoverageCache = null;

const hasLoginCredentials = () => Boolean(process.env.E2E_USERNAME && process.env.E2E_PASSWORD);
const hasSavedAuth = () => existsSync(AUTH_STATE_PATH);

function writeCoverageAuthState(origin = 'http://localhost:3000') {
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
            origin,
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

function toPosixPath(filePath) {
  return filePath.split(path.sep).join('/');
}

function walkSourceFiles(dir = 'src') {
  const entries = readdirSync(dir);
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...walkSourceFiles(fullPath));
      continue;
    }
    files.push(toPosixPath(fullPath));
  }
  return files;
}

function isEligibleSourceFile(file) {
  if (!/\.(js|jsx)$/.test(file)) return false;
  if (!file.startsWith('src/')) return false;
  if (file.includes('/__tests__/')) return false;
  if (file.includes('/test/')) return false;
  if (file.includes('.test.') || file.includes('.spec.')) return false;
  if (file.startsWith('src/data/')) return false;
  return !E2E_COVERAGE_EXCLUDES.has(file);
}

function expectedCoverageFiles() {
  return walkSourceFiles().filter(isEligibleSourceFile).sort();
}

function hasCoverageCounters(fileCoverage) {
  return (
    Object.keys(fileCoverage.statementMap || {}).length > 0 ||
    Object.keys(fileCoverage.fnMap || {}).length > 0 ||
    Object.keys(fileCoverage.branchMap || {}).length > 0
  );
}

function normalizeCoverageKey(key) {
  const posixKey = key.replaceAll('\\', '/');
  const srcIndex = posixKey.lastIndexOf('/src/');
  if (srcIndex >= 0) return posixKey.slice(srcIndex + 1);
  if (posixKey.startsWith('src/')) return posixKey;
  return posixKey;
}

function verifyAllEligibleFilesIncluded() {
  if (!existsSync(COVERAGE_SUMMARY_PATH)) {
    const { reportFiles } = collectBaselineCoverage();
    return { ok: false, missing: reportFiles, expectedCount: reportFiles.length, actualCount: 0 };
  }

  const summary = JSON.parse(readFileSync(COVERAGE_SUMMARY_PATH, 'utf8'));
  const actual = new Set(
    Object.keys(summary)
      .filter((file) => file !== 'total')
      .map(normalizeCoverageKey)
  );
  const { reportFiles } = collectBaselineCoverage();
  const expected = reportFiles;
  const missing = expected.filter((file) => !actual.has(file));
  if (missing.length > 0) {
    console.error(
      `\n[e2e-coverage] Coverage report is missing ${missing.length} eligible source file(s).\n` +
        `  Expected eligible files: ${expected.length}\n` +
        `  Files in report: ${actual.size}\n` +
        '  First missing files:\n' +
        missing
          .slice(0, 25)
          .map((file) => `    - ${file}`)
          .join('\n') +
        '\n'
    );
  } else {
    console.log(
      `[e2e-coverage] Coverage report includes all ${expected.length} eligible source files.`
    );
  }
  return {
    ok: missing.length === 0,
    missing,
    expectedCount: expected.length,
    actualCount: actual.size,
  };
}

function collectBaselineCoverage() {
  if (baselineCoverageCache) return baselineCoverageCache;

  const instrumenter = createInstrumenter({
    coverageVariable: '__coverage__',
    esModules: true,
    produceSourceMap: true,
  });
  const baseline = {};
  const failed = [];
  const skippedEmpty = [];
  const reportFiles = [];

  for (const file of expectedCoverageFiles()) {
    try {
      instrumenter.instrumentSync(readFileSync(file, 'utf8'), path.resolve(file));
      const fileCoverage = instrumenter.lastFileCoverage();
      if (!hasCoverageCounters(fileCoverage)) {
        skippedEmpty.push(file);
        continue;
      }
      baseline[fileCoverage.path] = fileCoverage;
      reportFiles.push(normalizeCoverageKey(fileCoverage.path));
    } catch (error) {
      failed.push(`${file}: ${error?.message || String(error)}`);
    }
  }

  baselineCoverageCache = {
    baseline,
    failed,
    skippedEmpty,
    reportFiles: reportFiles.sort(),
  };

  return baselineCoverageCache;
}

function writeAllFilesCoverageBaseline() {
  const { baseline, failed, skippedEmpty } = collectBaselineCoverage();

  if (failed.length > 0) {
    console.error(
      '\n[e2e-coverage] Failed to build zero-coverage baseline for source files.\n' +
        failed
          .slice(0, 25)
          .map((entry) => `    - ${entry}`)
          .join('\n') +
        '\n'
    );
    return false;
  }

  mkdirSync(NYC_OUTPUT_DIR, { recursive: true });
  writeFileSync(path.join(NYC_OUTPUT_DIR, 'all-source-files.json'), JSON.stringify(baseline));
  console.log(
    `[e2e-coverage] Added zero-coverage baseline for ${Object.keys(baseline).length} coverable eligible source files.`
  );
  if (skippedEmpty.length > 0) {
    console.log(
      `[e2e-coverage] Skipped ${skippedEmpty.length} empty source file(s) with no executable coverage counters.`
    );
  }
  return true;
}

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

const hasCreds = hasLoginCredentials();
const createdSyntheticAuth = !hasCreds && !hasSavedAuth();
if (createdSyntheticAuth) {
  writeCoverageAuthState(`http://localhost:${coveragePort}`);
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
    '--workers=1',
    ...OFFLINE_COVERAGE_SPECS
  );
  console.log(
    '[e2e-coverage] E2E login credentials not found; running deterministic mocked coverage specs without the setup dependency.'
  );
}

const testResult = spawnSync('npx', playwrightArgs, {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    VITE_E2E_COVERAGE: 'true',
    E2E_FRESH_SERVER: 'true',
    E2E_PORT: String(coveragePort),
  },
});

if (createdSyntheticAuth) {
  rmSync(AUTH_STATE_PATH, { force: true });
}

if ((testResult.status ?? 1) !== 0 && listCoverageFiles().length === 0) {
  process.exit(testResult.status ?? 1);
}

// Step 3: Normalize .nyc_output files (fixes corrupted branchMap keys from vite-plugin-istanbul).
const normalizeResult = spawnSync('node', ['scripts/coverage-normalize-nyc.js'], { stdio: 'inherit', shell: true });
const runtimeCoverageFiles = listCoverageFiles();
const allFilesBaselineWritten = writeAllFilesCoverageBaseline();

const coverageFiles = listCoverageFiles();
if (runtimeCoverageFiles.length === 0) {
  console.error(
    '\n[e2e-coverage] No Istanbul coverage files were written to .nyc_output.\n' +
      '  Make sure specs import from e2e/fixtures/index.js and that the Vite server\n' +
      '  started with VITE_E2E_COVERAGE=true.\n'
  );
}

// Step 4: Generate the final coverage report from collected data.
const reportResult =
  coverageFiles.length > 0
    ? spawnSync(
        'npx',
        ['nyc', 'report', ...E2E_REPORTERS.flatMap((reporter) => [`--reporter=${reporter}`])],
        { stdio: 'inherit', shell: true }
      )
    : { status: 1 };

if (!existsSync(COVERAGE_SUMMARY_PATH)) {
  console.error(`\n[e2e-coverage] Missing ${COVERAGE_SUMMARY_PATH}.\n`);
}

const allFilesIncluded = verifyAllEligibleFilesIncluded();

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
  runtimeCoverageFiles.length === 0 ||
  !existsSync(COVERAGE_SUMMARY_PATH) ||
  !allFilesBaselineWritten ||
  !allFilesIncluded.ok ||
  (normalizeResult.status ?? 1) !== 0 ||
  (reportResult.status ?? 1) !== 0 ||
  (checkResult.status ?? 1) !== 0;
const testStatus = testResult.status ?? 1;
if (testStatus !== 0) {
  process.exit(testStatus);
}
process.exit(reportFailed ? 1 : 0);
