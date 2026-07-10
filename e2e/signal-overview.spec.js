// @ts-check
/* global window, Buffer */
import { test, expect } from './fixtures/index.js';

// Self-seeded auth (no login dependency) + fully mocked Signal APIs, mirroring
// the ta-mock/skill-mock pattern (see e2e/ta-console.spec.js, e2e/skill-marketplace.spec.js).
// Runs under the `signal-mock` project. Exercises the Overview view: KPI row,
// noise-reduction funnel, scenario fixtures, engine activity, and source health —
// all fed by a mocked GET /api/v1/signal/overview, matching the real service's
// live-verified response shape (see aziron-signal's README/plan docs).

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;
}

const seedAuth = async (page) => {
  const token = makeJwt({ sub: 'signal-e2e', exp: Math.floor(Date.now() / 1000) + 3600 });
  const state = {
    token,
    refreshToken: 'signal-e2e-refresh',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'signal-e2e@aziron.local',
      first_name: 'Signal',
      last_name: 'E2E',
      role: 'admin', // admin bypasses the az_signal_* group check (isSignalUser)
      groups: ['az_signal_admin'],
    },
  };
  await page.addInitScript((s) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(s));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, state);
};

const OVERVIEW = {
  ingested: 108,
  normalized: 108,
  correlated_groups: 3,
  suppressed: 104,
  parse_errors: 0,
  incidents: 1,
  open_incidents: 1,
  noise_reduction_pct: 96.3,
  mttr_seconds: 0,
  avg_confidence: 0,
  active_profile: 'demo',
  sources: {
    cloudwatch: { count: 62, last_seen: new Date().toISOString() },
    cloudtrail: { count: 12, last_seen: new Date().toISOString() },
  },
  activity: [
    {
      at: new Date().toISOString(),
      kind: 'incident',
      message: 'opened INC-2026-1001 on orders-db',
      detail: 'INC-2026-1001',
    },
    {
      at: new Date().toISOString(),
      kind: 'dedup',
      message: 'suppressed 42 duplicate alerts',
    },
  ],
};

const SCENARIOS = [
  {
    name: 'db-saturation',
    title: 'DB saturation',
    description: 'connection pool exhaustion storm, reopen wave',
    events: 108,
    duration_sec: 21.75,
  },
  {
    name: 'memory-leak',
    title: 'Memory leak',
    description: '3 OOM waves — one reopened ticket',
    events: 60,
    duration_sec: 15,
  },
];

const mockApi = async (page) => {
  // Generic empty fallback for unrelated app-shell calls (registered first so the
  // specific routes below win — Playwright matches newest-first).
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({ status: 200, json: { data: [], items: [], notifications: [] } })
  );

  await page.route('**/api/v1/apps', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            name: 'Aziron Signal',
            slug: 'signal-service',
            route_prefix: '/signal',
            access_mode: 'groups_only',
            status: 'active',
          },
        ],
      },
    })
  );

  await page.route('**/api/v1/signal/overview', (route) => route.fulfill({ json: OVERVIEW }));
  await page.route('**/api/v1/signal/scenarios', (route) => route.fulfill({ json: SCENARIOS }));
  await page.route('**/api/v1/signal/scenarios/*/run*', (route) =>
    route.fulfill({
      status: 202,
      json: { status: 'started', scenario: 'db-saturation', events: 108, duration_sec: 21.75 },
    })
  );
};

// The KpiRow value (e.g. "108") is not unique on the page — the same overview
// field can also appear in the NoiseFunnel's own stages or a scenario's event
// count. Scope to the specific KPI card by walking up from its label span
// (icon-row div, then the card's own root div are its two ancestors) and
// reading the value from that card alone.
const kpiValue = (page, label) =>
  page.getByText(label, { exact: true }).locator('xpath=../..').locator('.text-3xl');

test.describe('Signal — Overview', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await mockApi(page);
  });

  test('renders KPIs, noise funnel, activity, and source health from the mocked engine snapshot', async ({
    page,
  }) => {
    await page.goto('/signal');
    await expect(page.getByRole('heading', { name: 'Signal — AIOps' })).toBeVisible();

    // KPI row
    await expect(page.getByText('Alerts ingested')).toBeVisible();
    await expect(kpiValue(page, 'Alerts ingested')).toHaveText('108');
    await expect(page.getByText('96.3%', { exact: true })).toBeVisible();

    // Noise-reduction funnel
    await expect(page.getByText('Noise-reduction pipeline')).toBeVisible();
    await expect(page.getByText('96.3% noise reduction')).toBeVisible();

    // Engine activity — the clickable entry carries the incident id
    await expect(page.getByText('opened INC-2026-1001 on orders-db')).toBeVisible();
    await expect(page.getByText('suppressed 42 duplicate alerts')).toBeVisible();

    // Source health
    await expect(page.getByText('CloudWatch')).toBeVisible();
    await expect(page.getByText('CloudTrail')).toBeVisible();
  });

  test('the active profile is shown in the subtitle', async ({ page }) => {
    await page.goto('/signal');
    await expect(page.getByText('demo', { exact: false })).toBeVisible();
  });

  test('clicking an activity entry with an incident id navigates to its detail page', async ({
    page,
  }) => {
    await page.route('**/api/v1/signal/incidents/INC-2026-1001', (route) =>
      route.fulfill({
        json: {
          id: 'INC-2026-1001',
          state: 'OPEN',
          severity: 'critical',
          title: 'Database connection pool exhaustion — orders-db',
          service: 'orders-db',
        },
      })
    );
    await page.goto('/signal');
    await page.getByText('opened INC-2026-1001 on orders-db').click();
    await expect(page).toHaveURL(/\/signal\/incidents\/INC-2026-1001/);
  });

  test('lists the scenario fixtures and runs one at 2×', async ({ page }) => {
    await page.goto('/signal');
    await expect(page.getByText('DB saturation')).toBeVisible();
    await expect(page.getByText('Memory leak')).toBeVisible();

    const runRequest = page.waitForRequest(
      (req) =>
        req.url().includes('/api/v1/signal/scenarios/db-saturation/run') && req.method() === 'POST'
    );
    // getByText targets the specific title <div>, not its ancestors; walking up one
    // parent lands on the card's own root <div> (title/description/buttons are siblings).
    const card = page.getByText('DB saturation', { exact: true }).locator('xpath=..');
    await card.getByRole('button', { name: /run 2×/i }).click();
    const request = await runRequest;
    expect(request.url()).toContain('speed=2');
  });

  test('refresh re-fetches the overview snapshot', async ({ page }) => {
    await page.goto('/signal');
    await expect(kpiValue(page, 'Alerts ingested')).toHaveText('108');

    let calls = 0;
    await page.route('**/api/v1/signal/overview', (route) => {
      calls += 1;
      return route.fulfill({ json: { ...OVERVIEW, ingested: 999 } });
    });
    await page.getByRole('button', { name: /refresh/i }).click();
    await expect(kpiValue(page, 'Alerts ingested')).toHaveText('999');
    expect(calls).toBeGreaterThan(0);
  });

  test('shows the empty states when the engine has nothing yet', async ({ page }) => {
    await page.route('**/api/v1/signal/overview', (route) =>
      route.fulfill({
        json: {
          ingested: 0,
          suppressed: 0,
          incidents: 0,
          open_incidents: 0,
          noise_reduction_pct: 0,
          sources: {},
          activity: [],
        },
      })
    );
    await page.route('**/api/v1/signal/scenarios', (route) => route.fulfill({ json: [] }));
    await page.goto('/signal');
    await expect(page.getByText('No engine activity yet — run a scenario.')).toBeVisible();
    await expect(
      page.getByText('No events received yet. Run a scenario or the simulator CLI.')
    ).toBeVisible();
    await expect(page.getByText('No scenario fixtures')).toBeVisible();
  });
});
