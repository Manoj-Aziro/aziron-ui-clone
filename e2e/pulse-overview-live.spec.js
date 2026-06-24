// @ts-check
// Live route-level coverage for /pulse. This spec does not mock Pulse APIs: it
// injects a real local JWT and verifies the dashboard renders from the same
// backend endpoints used by the production UI.
import { test, expect } from './fixtures/index.js';
import { BACKEND_BASE_URL, getPulseToken, injectPulseAuth } from './utils/pulse-helpers.js';

const token = getPulseToken();

async function pulseGet(request, path) {
  const response = await request.get(`${BACKEND_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 30000,
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { error: text };
  }
  return { ok: response.ok(), status: response.status(), body };
}

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test.describe('Pulse overview live data', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN or sign in to populate storageState).');

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
    await context.addInitScript(() => {
      globalThis.localStorage.setItem('aziron:left-sidebar-open', 'false');
      globalThis.localStorage.removeItem('aziron_backend_url');
    });
  });

  test('renders the prototype overview from live Pulse API responses', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);

    const [
      dashboard,
      inbox,
      sessions,
      connections,
      repoIntelligence,
      autonomy,
      flowRuns,
      testRuns,
      fleet,
    ] = await Promise.all([
      pulseGet(request, '/api/v1/pulse/dashboard'),
      pulseGet(request, '/api/v1/pulse/inbox?status=all&limit=200'),
      pulseGet(request, '/api/v1/pulse/sessions?limit=50'),
      pulseGet(request, '/api/v1/pulse/git-connections'),
      pulseGet(request, '/api/v1/pulse/repo-intelligence'),
      pulseGet(request, '/api/v1/pulse/autonomy'),
      pulseGet(request, '/api/v1/pulse/flow-runs?limit=20'),
      pulseGet(request, '/api/v1/pulse/test-runs?limit=100'),
      pulseGet(request, '/api/v1/pulse/fleet'),
    ]);

    for (const [name, result] of Object.entries({
      dashboard,
      inbox,
      sessions,
      connections,
      repoIntelligence,
      autonomy,
      flowRuns,
      testRuns,
      fleet,
    })) {
      expect(result.ok, `${name} live API failed: ${result.status}`).toBeTruthy();
    }

    const expectedResponses = [
      /\/api\/v1\/pulse\/dashboard$/,
      /\/api\/v1\/pulse\/inbox\?/,
      /\/api\/v1\/pulse\/sessions\?/,
      /\/api\/v1\/pulse\/git-connections$/,
      /\/api\/v1\/pulse\/repo-intelligence$/,
      /\/api\/v1\/pulse\/autonomy$/,
      /\/api\/v1\/pulse\/flow-runs\?/,
      /\/api\/v1\/pulse\/test-runs\?/,
      /\/api\/v1\/pulse\/fleet$/,
    ];
    const responseWaits = expectedResponses.map((pattern) =>
      page.waitForResponse((response) => {
        const url = response.url();
        return pattern.test(url) && response.status() < 500;
      })
    );

    await page.goto('/pulse', { waitUntil: 'domcontentloaded' });
    await Promise.all(responseWaits);

    await expect(page.getByRole('heading', { name: 'Mission Control' })).toBeVisible();
    const fleetPulse = page.locator('section[aria-label="Fleet pulse"]');
    const attention = page.locator('section[aria-label="Needs attention"]');
    const pulseInbox = page.locator('section[aria-label="Pulse inbox"]');
    const liveStream = page.locator('aside').filter({ hasText: 'Live stream' });

    await expect(fleetPulse).toBeVisible();
    await expect(attention).toBeVisible();
    await expect(pulseInbox).toBeVisible();
    await expect(liveStream).toBeVisible();

    await expect(fleetPulse.locator('a, button').filter({ hasText: 'Runs today' })).toContainText(
      String(dashboard.body.test_runs_today ?? 0)
    );
    await expect(fleetPulse.locator('a, button').filter({ hasText: 'Standing red' })).toContainText(
      String(dashboard.body.standing_red ?? 0)
    );
    await expect(fleetPulse.locator('a, button').filter({ hasText: 'PR Reviews' })).toContainText(
      String(dashboard.body.pr_reviews ?? 0)
    );
    await expect(fleetPulse.locator('a, button').filter({ hasText: 'Risk model' })).toContainText(
      'n/a'
    );

    const inboxItems = inbox.body.items || [];
    await expect(pulseInbox).toContainText(`${inboxItems.length} items`);
    if (inboxItems.length > 0) {
      await expect(pulseInbox).toContainText(inboxItems[0].repo_full_name);
    }

    const openBacklog = dashboard.body.inbox_open ?? inboxItems.length;
    if (openBacklog > 0) {
      await expect(attention).toContainText(`${openBacklog.toLocaleString()} open inbox items`);
    }
    if ((dashboard.body.failed_sessions || 0) > 0) {
      await expect(attention).toContainText(
        `${Number(dashboard.body.failed_sessions).toLocaleString()} Pulse sessions failed`
      );
    }

    const activityTotal =
      (flowRuns.body.runs || []).length +
      (sessions.body.sessions || []).filter((session) => !session.flow_run_id).length;
    await expect(
      liveStream.getByRole('button', {
        name: new RegExp(`All\\s+${escapeRegExp(String(activityTotal))}`),
      })
    ).toBeVisible();

    const connectedRepos = connections.body.connections || [];
    const indexedRepos = repoIntelligence.body.repositories || [];
    expect(connectedRepos.length, 'live git connection data was empty').toBeGreaterThan(0);
    expect(indexedRepos.length, 'live repo intelligence data was empty').toBeGreaterThan(0);
    expect(fleet.body.capacity, 'live fleet capacity was missing').toBeTruthy();
    expect(testRuns.body.runs, 'live test run list was missing').toBeDefined();
    expect(autonomy.body.auto_mode_enabled, 'live autonomy payload was missing').toBeDefined();
  });
});
