// @ts-check
/* global window, Buffer */
import { test, expect } from './fixtures/index.js';

// Self-seeded auth (no login dependency) + fully mocked Signal APIs, mirroring
// the ta-mock/skill-mock pattern. Runs under the `signal-mock` project.
// Exercises the Incidents board: four-lane grouping, state/severity/service
// filters, the empty state, and the human-declare path (POST .../incidents/declare
// — the same engine path Slack/Teams/Jira intake use).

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
      role: 'admin',
      groups: ['az_signal_admin'],
    },
  };
  await page.addInitScript((s) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(s));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, state);
};

const INCIDENTS = [
  {
    id: 'INC-1',
    state: 'OPEN',
    severity: 'P1',
    title: 'orders-db saturation',
    service: 'orders-db',
    sources: ['cloudwatch'],
    event_count: 42,
    suppressed_count: 99,
    opened_at: new Date().toISOString(),
    jira: { key: 'OPS-4801', simulated: true },
    rca: { confidence: 92, pending: false },
  },
  {
    id: 'INC-2',
    state: 'FORMING',
    severity: 'P3',
    title: 'checkout-api latency creeping up',
    service: 'checkout-api',
    opened_at: new Date().toISOString(),
  },
];

const TOPOLOGY = {
  nodes: [{ name: 'orders-db' }, { name: 'checkout-api' }, { name: 'orders-api' }],
};

const mockApi = async (page) => {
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

  await page.route('**/api/v1/signal/incidents', (route) => route.fulfill({ json: INCIDENTS }));
  await page.route('**/api/v1/signal/topology', (route) => route.fulfill({ json: TOPOLOGY }));
};

test.describe('Signal — Incidents board', () => {
  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await mockApi(page);
  });

  test('renders the four-lane board grouped by state, with header counts', async ({ page }) => {
    await page.goto('/signal/incidents');
    await expect(page.getByRole('heading', { name: 'Incidents' })).toBeVisible();
    await expect(page.getByText(/2 total · 1 open · 1 forming/)).toBeVisible();

    await expect(page.getByText('orders-db saturation')).toBeVisible();
    await expect(page.getByText('checkout-api latency creeping up')).toBeVisible();
    await expect(page.getByText('OPS-4801')).toBeVisible();
    await expect(page.getByText('RCA 92%')).toBeVisible();
  });

  test('filters the board down to a single state', async ({ page }) => {
    await page.goto('/signal/incidents');
    await expect(page.getByText('orders-db saturation')).toBeVisible();

    // The shared custom <Select> mirrors the raw `value` (not its label) into the
    // trigger before opening it, so all three filters show "all", not their
    // labels. State/severity/service are rendered in that fixed order, so the
    // first "all" trigger is the state filter.
    await page.getByRole('button', { name: 'all', exact: true }).first().click();
    await page.getByRole('button', { name: 'Forming', exact: true }).click();

    await expect(page.getByText('checkout-api latency creeping up')).toBeVisible();
    await expect(page.getByText('orders-db saturation')).not.toBeVisible();
  });

  test('filters the board down to a single service', async ({ page }) => {
    await page.goto('/signal/incidents');
    // Third "all" trigger in DOM order (state, severity, service).
    await page.getByRole('button', { name: 'all', exact: true }).nth(2).click();
    await page.getByRole('button', { name: 'orders-db', exact: true }).click();

    await expect(page.getByText('orders-db saturation')).toBeVisible();
    await expect(page.getByText('checkout-api latency creeping up')).not.toBeVisible();
  });

  test('shows the empty state when no incident matches the filters', async ({ page }) => {
    await page.route('**/api/v1/signal/incidents', (route) => route.fulfill({ json: [] }));
    await page.goto('/signal/incidents');
    await expect(page.getByRole('heading', { name: 'No incidents match' })).toBeVisible();
  });

  test('declares an incident on a service with no open incident and navigates to it', async ({
    page,
  }) => {
    await page.route('**/api/v1/signal/incidents/declare', (route) =>
      route.fulfill({
        json: { incident: { id: 'INC-9', state: 'OPEN', service: 'orders-api' } },
      })
    );
    await page.route('**/api/v1/signal/incidents/INC-9', (route) =>
      route.fulfill({
        json: {
          id: 'INC-9',
          state: 'OPEN',
          severity: 'P3',
          title: 'checkout errors',
          service: 'orders-api',
        },
      })
    );

    await page.goto('/signal/incidents');
    await page.getByRole('button', { name: /declare incident/i }).click();
    await expect(page.getByText('Declare an incident')).toBeVisible();
    await page.getByLabel('What is broken?').fill('checkout errors after the 14:00 deploy');

    // Set up the wait immediately before the action that triggers it — this
    // config's actionTimeout (15s) is shorter than goto+dialog-open+fill can
    // legitimately take, so registering it any earlier risks it expiring before
    // the click ever fires the request.
    const declareRequest = page.waitForRequest(
      (req) => req.url().includes('/api/v1/signal/incidents/declare') && req.method() === 'POST'
    );
    await page.getByRole('button', { name: /^declare$/i }).click();

    const request = await declareRequest;
    const body = request.postDataJSON();
    expect(body.title).toBe('checkout errors after the 14:00 deploy');
    expect(body.severity).toBe('P3'); // default severity
    expect(body.channel).toBe('ui');

    await expect(page).toHaveURL(/\/signal\/incidents\/INC-9/);
  });

  test('declaring on a service with an already-open incident attaches to it instead of opening a duplicate', async ({
    page,
  }) => {
    // The backend enforces this; the UI contract is simply that it navigates to
    // whatever incident id the declare response returns — proving the same
    // "attach, don't duplicate" response shape drives the same navigation.
    await page.route('**/api/v1/signal/incidents/declare', (route) =>
      route.fulfill({ json: { incident: { id: 'INC-1', state: 'OPEN' } } })
    );
    await page.route('**/api/v1/signal/incidents/INC-1', (route) =>
      route.fulfill({ json: INCIDENTS[0] })
    );

    await page.goto('/signal/incidents');
    await page.getByRole('button', { name: /declare incident/i }).click();
    await page.getByLabel('What is broken?').fill('more orders-db errors');
    await page.getByRole('button', { name: /^declare$/i }).click();

    await expect(page).toHaveURL(/\/signal\/incidents\/INC-1/);
  });

  test('cancel closes the declare dialog without submitting', async ({ page }) => {
    await page.goto('/signal/incidents');
    await page.getByRole('button', { name: /declare incident/i }).click();
    await expect(page.getByText('Declare an incident')).toBeVisible();
    await page.getByRole('button', { name: /cancel/i }).click();
    await expect(page.getByText('Declare an incident')).not.toBeVisible();
  });
});
