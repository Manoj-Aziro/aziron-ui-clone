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

// Dev/preview server port. Defaults to 3000 (vite.config.js), but coverage runs may
// pass E2E_PORT when 3000 is busy (see scripts/e2e-coverage.js) so the instrumented
// server, baseURL, and webServer.url all agree on the same port.
const PORT = Number(process.env.E2E_PORT) || 3000;
// Jenkins points E2E_BASE_URL at the already-deployed stg02 UI. When it is set,
// Playwright must not start a second local Vite server.
const EXTERNAL_BASE_URL = process.env.E2E_BASE_URL?.trim();
const BASE_URL = EXTERNAL_BASE_URL || `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : LOCAL_WORKERS,
  reporter: 'html',
  timeout: 30000,
  expect: { timeout: 10000 },

  use: {
    baseURL: BASE_URL,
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

    // Authenticated tests — reuse saved session. The live Pulse pipeline tests self-authenticate
    // (inject a token via PULSE_E2E_TOKEN), so they run under their own `pulse-live` project, not here.
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/user.json',
      },
      dependencies: ['setup'],
      testIgnore: [
        /(^|\/)auth\.spec\.js$/,
        /pulse-fix-confirm\.spec\.js/,
        /pr-review-workspace\.spec\.js/,
        /talent-assurance-auth\.spec\.js/,
        /pulse-pipelines\.spec\.js/,
        /pulse-ut-flow-mock\.spec\.js/,
        /pulse-ut-flow-live\.spec\.js/,
        /pulse-verdict-honesty-live\.spec\.js/,
        /pulse-signalchain-agents-live\.spec\.js/,
        /pulse-demo-verify-live\.spec\.js/,
        /canvas-.*\.spec\.js/,
        /ta-.*\.spec\.js/,
        /signal-(overview|incidents)\.spec\.js/,
        /skill-editor-mobile\.spec\.js/,
      ],
    },

    // Canvas Studio + Projects specs: disabled until the canvas backend is deployed.
    // Re-enable by restoring this project block.
    // {
    //   name: 'canvas-studio',
    //   use: { ...devices['Desktop Chrome'] },
    //   testMatch: /canvas-(studio-.*|projects)\.spec\.js/,
    // },

    // Talent Assurance specs: fully API-mocked + auth-self-seeded (az_ta_* groups in
    // localStorage), like canvas-studio. The candidate-room spec needs fake media
    // devices for the camera/screen enforcement flow.
    {
      name: 'ta-mock',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--auto-accept-this-tab-capture',
          ],
        },
        permissions: ['camera', 'microphone'],
      },
      testMatch: /(ta-.*|talent-assurance-auth)\.spec\.js/,
    },

    // Skill marketplace specs: fully API-mocked + auth-self-seeded (no login
    // dependency), like ta-mock. Deterministic skill fixtures exercise the
    // target-icon stack, faceted filters, detail sheet, and install handoff.
    {
      name: 'skill-mock',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /skill-marketplace\.spec\.js/,
    },

    // Skill detail (editor) responsiveness: same mocked/self-seeded setup as
    // skill-mock. Each describe block sets its own viewport (desktop vs phone),
    // so the project only supplies the browser defaults.
    {
      name: 'skill-editor-mock',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /skill-editor-mobile\.spec\.js/,
    },

    // Signal (AIOps) specs: fully API-mocked + auth-self-seeded (az_signal_admin
    // group, or admin role, in localStorage), like ta-mock/skill-mock. Signal is
    // registered access_mode=groups_only, so the default chromium session's live
    // test user has no guaranteed az_signal_* membership — self-seeding keeps
    // these deterministic and independent of a live aziron-signal backend.
    {
      name: 'signal-mock',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /signal-(overview|incidents)\.spec\.js/,
    },

    // PR Review workspace specs: fully API-mocked + auth-self-seeded, like
    // skill-mock. A stateful traceability mock exercises the complete flow:
    // dashboard panels, range persistence, gate filtering, suggestion + manual
    // Jira linking (mutation → refetch → re-render), enforcement modes, the
    // shift-left journey interactions, palette/refresh, and error toasts.
    {
      name: 'pr-review-mock',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /pr-review-workspace\.spec\.js/,
    },

    // UT fix-flow specs: fully API-mocked + auth-self-seeded, like skill-mock.
    // Deterministic flow-run / test-run / coverage-lens fixtures exercise the UT stage
    // presentation, skills visibility, the UT & Coverage rail pane, and the durable
    // test-run → fix-flow link, plus a classic five-stage regression page.
    {
      name: 'pulse-ut-mock',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /pulse-ut-flow-mock\.spec\.js/,
    },

    // Self-contained tests that do not depend on the shared authenticated setup.
    {
      name: 'chromium-unauth',
      use: { ...devices['Desktop Chrome'] },
      testMatch: [/(^|\/)auth\.spec\.js$/, /pulse-fix-confirm\.spec\.js/],
    },

    // Live Pulse pipeline tests (real agent runs): fix flow / RCA / PR review. No login dependency —
    // they seed auth from PULSE_E2E_TOKEN (or saved storageState) and drive real backend pipelines, so
    // they are opt-in: `npx playwright test --project=pulse-live`. Excluded from the default suite.
    {
      name: 'pulse-live',
      use: { ...devices['Desktop Chrome'] },
      testMatch:
        /pulse-(pipelines|overview-live|needs-attention|ut-flow-live|verdict-honesty-live|demo-verify-live|signalchain-agents-live|flow-models-live)\.spec\.js/,
    },
  ],

  webServer: EXTERNAL_BASE_URL
    ? undefined
    : {
        command: 'npm run dev', // switch to 'npm run preview' after `npm run build` for faster serving
        url: BASE_URL,
        // Local default: reuse whatever is on port 3000 so tests always run whether or
        // not a dev server is already up. CI: always start a fresh, self-contained server.
        // Coverage runs: `scripts/e2e-coverage.js` sets E2E_FRESH_SERVER=true so Playwright
        // boots a new server with VITE_E2E_COVERAGE=true — required for vite-plugin-istanbul
        // to instrument the bundle. Reusing an uninstrumented dev server silently produces
        // no coverage data.
        reuseExistingServer: !process.env.CI && !process.env.E2E_FRESH_SERVER,
      },
});
