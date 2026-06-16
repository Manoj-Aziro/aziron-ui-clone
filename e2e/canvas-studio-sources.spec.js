// @ts-check
// Canvas Studio — DATA SOURCES flow (connector catalog → pick a connected App Connect account →
// name + optional path/rowsPath/query → Save).
//
// Pure UI-contract test (every backend call stubbed via page.route): drives the real
// SourceCatalogSheet + EnvironmentRail Sources panel against mocked endpoints and asserts the
// exact POST/DELETE/steer payloads. Auth is self-seeded (fake JWT in localStorage); no live
// backend is involved.
//
// IMPORTANT: this file is named `canvas-studio-sources` (not `canvas-sources`) so it matches the
// `canvas-studio` Playwright project's testMatch (/canvas-studio-.*\.spec\.js/). A bare
// `canvas-sources.spec.js` would match no project and silently never run.
import { test, expect } from './fixtures/index.js';

const PROJECT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const SESSION_ID = '11111111-2222-4333-8444-555555555555';
const BRANCH = 'canvas/abcd1234/7c9e6679';

const PROJECT = {
  id: PROJECT_ID,
  name: 'Revenue Ops',
  prompt: 'Build a revenue dashboard',
  status: 'ready',
  host_status: 'none',
  active_session_id: SESSION_ID,
  git_branch: BRANCH,
};

// Connector catalog (canvas.go ListConnectors). A "ready" SQL connector (selectable) and a
// "soon" REST connector (badge only, not selectable).
const CONNECTORS = {
  data: [
    { name: 'PostgreSQL', sub: 'SQL database', icon: 'database', kind: 'sql', state: 'ready' },
    { name: 'Jira', sub: 'Issues & projects', icon: 'square-kanban', kind: 'rest', state: 'soon' },
  ],
};

// App Connect accounts. The SQL connector (kind:'sql') only accepts postgresql/mysql/oracledb
// providers with an active/connected status — so this row is selectable for PostgreSQL.
const ACCOUNT = {
  id: 'conn-pg-123',
  provider: 'postgresql',
  status: 'active',
  account_email: 'ops@aziro.com',
};
const APP_CONNECTIONS = { connections: [ACCOUNT] };

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

function fakeJwt() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ exp, user_id: 'u-1' })}.e2e`;
}

async function seedAuth(page) {
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  await page.addInitScript(
    ([token, exp]) => {
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token,
          refreshToken: null,
          expiresAt: exp,
          user: { id: 'u-1', email: 'aziron@aziro.com', name: 'Aziron User' },
        })
      );
    },
    [fakeJwt(), expiresAt]
  );
}

// Mocks every endpoint the studio touches. Options:
//   steers   — array; each /steer POST body is pushed here (assert what was sent)
//   live     — session status: 'running' (live/steerable) when true, 'completed' otherwise
//   sources  — the GET /sources list (the Sources panel renders these as removable rows)
//   added    — array; each POST /sources body is pushed here
//   removed  — array; each DELETE /sources/{name} name is pushed here
//   accounts — the GET /app-connections list (default: one matching postgres account)
async function mockStudioApis(
  page,
  { steers, live = true, sources = [], added, removed, accounts = APP_CONNECTIONS } = {}
) {
  // Generic catch-all for any /api call we didn't model — empty payload. Register FIRST: Playwright
  // evaluates route handlers in LIFO order, so every specific stub below overrides this.
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  // App Connect accounts (loaded when a connector is picked) — must win over the catch-all.
  await page.route('**/api/v1/app-connections', (route) => json(route, accounts));

  await page.route('**/api/v1/pulse/sessions/*/events/stream**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' })
  );
  // A completed turn so ChatSlice reports the agent idle (no bearing on sources, keeps the page calm).
  await page.route('**/api/v1/pulse/sessions/*/events**', (route) =>
    json(route, {
      events: [
        { event_type: 'agent.taskCompleted', created_at: new Date(Date.now() - 2000).toISOString() },
      ],
    })
  );
  await page.route(`**/api/v1/pulse/sessions/${SESSION_ID}`, (route) =>
    json(route, {
      id: SESSION_ID,
      status: live ? 'running' : 'completed',
      session_type: 'canvas',
      branch_name: BRANCH,
    })
  );
  await page.route('**/api/v1/pulse/sessions/*/app/status', (route) =>
    json(route, { data: { ready: false, state: 'preparing' } })
  );
  await page.route('**/api/v1/pulse/sessions/*/changes**', (route) => json(route, { files: [] }));
  // Steer endpoint — capture the body so the test can assert what was sent.
  await page.route('**/api/v1/pulse/sessions/*/steer', (route) => {
    steers?.push(route.request().postDataJSON());
    return json(route, { ok: true });
  });

  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/versions`, (route) =>
    json(route, { data: { bound: false, versions: [] } })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/next-suggestions`, (route) =>
    json(route, { data: [] })
  );
  await page.route('**/api/v1/pulse/canvas/connectors', (route) => json(route, CONNECTORS));

  // Configured sources: GET returns the current list; POST captures the new cfg; DELETE captures
  // the removed name. Keep a mutable working copy so GET/POST/DELETE stay consistent.
  const working = [...sources];
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sources/**`, (route) => {
    if (route.request().method() === 'DELETE') {
      // Path tail is the encoded source name.
      const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
      removed?.push(name);
      const next = working.filter((s) => s.name !== name);
      working.length = 0;
      working.push(...next);
      return json(route, { data: working });
    }
    return json(route, { data: working });
  });
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sources`, (route) => {
    if (route.request().method() === 'POST') {
      const cfg = route.request().postDataJSON();
      added?.push(cfg);
      working.push({ name: cfg.name, kind: cfg.kind, connEnv: cfg.connEnv });
      return json(route, { data: working });
    }
    return json(route, { data: working });
  });

  // The bare project GET (no trailing path) must come AFTER the path-specific stubs above.
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
    json(route, { data: PROJECT })
  );
}

// Opens "Add source", picks the ready connector, and waits for the config form.
async function openAddSourceAndPick(page) {
  await page.getByRole('button', { name: 'Add source' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('PostgreSQL')).toBeVisible();
  // The "soon" connector shows a badge, not a Select button.
  await expect(sheet.getByText('Soon')).toBeVisible();
  await sheet.getByRole('button', { name: 'Select' }).first().click();
  await expect(sheet.getByText('Connect PostgreSQL')).toBeVisible();
  return sheet;
}

test.describe('Canvas Studio — Data sources', () => {
  test('Add source captures the connector config and saves it (no live steer wiring asserted here)', async ({
    page,
  }) => {
    const added = [];
    await seedAuth(page);
    await mockStudioApis(page, { added });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const sheet = await openAddSourceAndPick(page);

    // Pick the connected account, then Save.
    await sheet.getByRole('button', { name: /ops@aziro\.com/ }).click();
    await sheet.getByRole('button', { name: 'Add source' }).click();

    await expect.poll(() => added.length).toBeGreaterThan(0);
    const cfg = added[0];
    expect(cfg.kind).toBe('sql');
    expect(cfg.connRef).toBe(ACCOUNT.id); // the chosen account id (no secret travels)
    expect(cfg.provider).toBe(ACCOUNT.provider);
    expect(cfg.name).toBe('postgresql'); // slug of the connector name
    expect(cfg.driver).toBe('postgres'); // SQL connectors carry their driver
  });

  test('the saved source appears in the Sources panel', async ({ page }) => {
    const added = [];
    await seedAuth(page);
    await mockStudioApis(page, { added });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const sheet = await openAddSourceAndPick(page);
    await sheet.getByRole('button', { name: /ops@aziro\.com/ }).click();
    await sheet.getByRole('button', { name: 'Add source' }).click();

    await expect.poll(() => added.length).toBeGreaterThan(0);
    // The Sources panel re-renders from the POST response (which now includes the new source),
    // so the saved source name shows up as a row in the Environment rail.
    await expect(page.getByText('postgresql', { exact: true })).toBeVisible();
  });

  test('removing a source fires DELETE /sources/{name}', async ({ page }) => {
    const removed = [];
    await seedAuth(page);
    // Seed an existing configured source so the panel shows a removable row.
    await mockStudioApis(page, {
      removed,
      sources: [{ name: 'orders_db', kind: 'sql', connEnv: 'CANVAS_SRC_ORDERS' }],
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // The seeded source renders in the rail's Sources panel.
    await expect(page.getByText('orders_db')).toBeVisible();

    // The remove button is opacity-0 until hover; force the click (it is in the DOM + enabled).
    await page.getByRole('button', { name: 'Remove source' }).first().click({ force: true });

    await expect.poll(() => removed.length).toBeGreaterThan(0);
    expect(removed[0]).toBe('orders_db');
    // The row is gone after the DELETE response.
    await expect(page.getByText('orders_db')).toHaveCount(0);
  });

  test('adding a source to a LIVE session steers the agent to integrate it (by name, into canvas.routes.json)', async ({
    page,
  }) => {
    const steers = [];
    const added = [];
    await seedAuth(page);
    await mockStudioApis(page, { steers, added, live: true }); // session 'running' → steerable
    await page.goto(`/canvas/${PROJECT_ID}`);

    const sheet = await openAddSourceAndPick(page);
    await sheet.getByRole('button', { name: /ops@aziro\.com/ }).click();
    await sheet.getByRole('button', { name: 'Add source' }).click();

    await expect.poll(() => added.length).toBeGreaterThan(0);
    // The live agent is steered to integrate the new source right now.
    await expect.poll(() => steers.length).toBeGreaterThan(0);
    const msg = steers[steers.length - 1]?.message || '';
    expect(msg).toMatch(/integrate it into the app now/i);
    expect(msg).toMatch(/canvas\.routes\.json/);
    expect(msg).toContain(added[0].name); // references the connected source by name
    expect(msg).toContain(added[0].connRef); // and copies the account ref verbatim
  });

  test('NEGATIVE: adding a source with NO live session does NOT steer (only POSTs the source)', async ({
    page,
  }) => {
    const steers = [];
    const added = [];
    await seedAuth(page);
    // live:false → the attached session is terminal/completed (no runner). handleSourceConnected
    // must no-op the steer; only the source POST fires.
    await mockStudioApis(page, { steers, added, live: false });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const sheet = await openAddSourceAndPick(page);
    await sheet.getByRole('button', { name: /ops@aziro\.com/ }).click();
    await sheet.getByRole('button', { name: 'Add source' }).click();

    // The source is saved…
    await expect.poll(() => added.length).toBeGreaterThan(0);
    // …but give any (erroneous) steer a chance to land, then assert none was sent.
    await page.waitForTimeout(500);
    expect(steers.filter((s) => s?.message !== '__pulse_stop__')).toHaveLength(0);
  });

  test('NEGATIVE: Save is blocked until both an account and a name are present', async ({
    page,
  }) => {
    const added = [];
    await seedAuth(page);
    await mockStudioApis(page, { added });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const sheet = await openAddSourceAndPick(page);

    // No account picked yet → Save disabled (the name auto-fills from the connector slug).
    const saveBtn = sheet.getByRole('button', { name: 'Add source' });
    await expect(saveBtn).toBeDisabled();

    // Pick the account → Save enabled.
    await sheet.getByRole('button', { name: /ops@aziro\.com/ }).click();
    await expect(saveBtn).toBeEnabled();

    // Clear the required name → Save disabled again, even with an account selected.
    const nameInput = sheet
      .locator('label', { hasText: 'Source name' })
      .locator('input');
    await nameInput.fill('');
    await expect(saveBtn).toBeDisabled();

    // Nothing was ever POSTed while the form was invalid.
    expect(added).toHaveLength(0);
  });

  test('NEGATIVE: with no connected account, Save stays disabled and a Connect-in-App-Connect CTA shows', async ({
    page,
  }) => {
    const added = [];
    await seedAuth(page);
    // No matching app-connection rows for the SQL connector.
    await mockStudioApis(page, { added, accounts: { connections: [] } });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const sheet = await openAddSourceAndPick(page);

    // The empty-account CTA is shown, and Save is disabled (no account to bind).
    await expect(sheet.getByText('No connected PostgreSQL account.')).toBeVisible();
    await expect(sheet.getByRole('button', { name: /Connect in App Connect/ })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Add source' })).toBeDisabled();
    expect(added).toHaveLength(0);
  });
});
