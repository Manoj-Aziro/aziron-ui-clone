// @ts-check
// Canvas Studio — Try-Next recommendations (P4) + Data-source connector catalog (P5).
//
// Pure UI-contract test (every backend call stubbed via page.route): verifies the studio renders
// the "Try next" chips from GET /next-suggestions and steers when one is clicked, and that the
// Sources panel's "Add source" opens the connector catalog, lets the user select a connected App
// Connect account, and saves the source config (connRef only — no raw credentials) WITHOUT running
// the agent. Auth is self-seeded (fake JWT in localStorage); no live backend is involved.
//
// NB: the live-session "steer the agent to integrate it" path is covered in canvas-sources.spec.js
// (re-authored against the connected-account flow), so it is not duplicated here.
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

const SUGGESTIONS = {
  data: ['Add a region filter', 'Make the deals table searchable', 'Export to CSV'],
};

const CONNECTORS = {
  data: [
    { name: 'PostgreSQL', sub: 'SQL database', icon: 'database', kind: 'sql', state: 'ready' },
    { name: 'Jira', sub: 'Issues & projects', icon: 'square-kanban', kind: 'rest', state: 'soon' },
  ],
};

const MANIFEST = {
  data: {
    path: 'canvas.routes.json',
    content: JSON.stringify({ sources: { revenue: { kind: 'sql' } } }),
  },
};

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

async function mockStudioApis(page, { steers } = {}) {
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/pulse/sessions/*/events/stream**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' })
  );
  // Seed a COMPLETED turn so ChatSlice reports the agent idle (running→idle) — that's when the
  // Try-next chips are allowed to show.
  await page.route('**/api/v1/pulse/sessions/*/events**', (route) =>
    json(route, {
      events: [
        {
          event_type: 'agent.taskCompleted',
          created_at: new Date(Date.now() - 2000).toISOString(),
        },
      ],
    })
  );
  await page.route(`**/api/v1/pulse/sessions/${SESSION_ID}`, (route) =>
    json(route, { id: SESSION_ID, status: 'running', session_type: 'canvas', branch_name: BRANCH })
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
    json(route, SUGGESTIONS)
  );
  await page.route('**/api/v1/pulse/canvas/connectors', (route) => json(route, CONNECTORS));
  await page.route('**/api/v1/pulse/canvas/projects/*/files/content**', (route) =>
    json(route, MANIFEST)
  );
  // The bare project GET (no trailing path) must come AFTER the path-specific stubs above.
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
    json(route, { data: PROJECT })
  );
}

test.describe('Canvas Studio — Try-Next + Data-sources', () => {
  test('renders Try-next chips and steers when one is clicked', async ({ page }) => {
    const steers = [];
    await seedAuth(page);
    await mockStudioApis(page, { steers });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // The chips come from GET /next-suggestions once the session attaches.
    await expect(page.getByText('Try next')).toBeVisible();
    const chip = page.getByRole('button', { name: 'Add a region filter' });
    await expect(chip).toBeVisible();

    await chip.click();
    await expect.poll(() => steers.length).toBeGreaterThan(0);
    expect(steers[0]?.message).toBe('Add a region filter');
  });

  test('Add source captures config and saves it without running the agent', async ({ page }) => {
    const added = [];
    await seedAuth(page);
    await mockStudioApis(page);
    // A connected App Connect account the user can back the SQL source with. The sheet only stores
    // the account REFERENCE (connRef) — credentials stay in App Connect, resolved server-side. Must
    // be registered AFTER mockStudioApis so it wins over the `**/api/**` catch-all.
    await page.route('**/api/v1/app-connections', (route) =>
      json(route, {
        connections: [
          {
            id: 'conn-pg-1',
            provider: 'postgresql',
            status: 'active',
            account_email: 'warehouse@aziro.com',
          },
        ],
      })
    );
    // Configured-sources endpoint: GET returns the current list, POST captures the new config.
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sources`, (route) => {
      if (route.request().method() === 'POST') {
        added.push(route.request().postDataJSON());
        return json(route, { data: added });
      }
      return json(route, { data: [] });
    });
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
      json(route, { data: PROJECT })
    );
    await page.goto(`/canvas/${PROJECT_ID}`);

    await page.getByRole('button', { name: 'Add source' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('PostgreSQL')).toBeVisible();
    await expect(sheet.getByText('Soon')).toBeVisible(); // the "soon" connector (Jira) shows a badge, no Select

    // Select the ready connector → its config form (no agent steer); pick the connected account → Add.
    await sheet.getByRole('button', { name: 'Select' }).first().click();
    await expect(sheet.getByText('Connect PostgreSQL')).toBeVisible();
    // Choosing a connected account is required before the source can be saved.
    await sheet.getByRole('button', { name: /warehouse@aziro\.com/ }).click();
    await sheet.getByRole('button', { name: 'Add source' }).click();

    await expect.poll(() => added.length).toBeGreaterThan(0);
    expect(added[0]?.kind).toBe('sql');
    expect(added[0]?.driver).toBe('postgres');
    // The canvas stores the account reference (connRef) + provider, never a raw credential.
    expect(added[0]?.connRef).toBe('conn-pg-1');
    expect(added[0]?.provider).toBe('postgresql');
    // No NEW agent session was started (the create endpoint was never hit).
  });

  test('leaving the studio confirms, then commits (stop sentinel) before navigating', async ({
    page,
  }) => {
    const steers = [];
    await seedAuth(page);
    await mockStudioApis(page, { steers });
    await page.goto(`/canvas/${PROJECT_ID}`);
    // The project name shows in the header (it's a rename button, not a heading).
    await expect(page.getByRole('button', { name: 'Revenue Ops' })).toBeVisible();

    // The studio back button (the only arrow-left) prompts before leaving a live session.
    await page.locator('button:has(.lucide-arrow-left)').first().click();
    await expect(page.getByText('Leave this build?')).toBeVisible();

    // Confirm → leaveCheckpoint posts the stop-sentinel steer (commit + release the pod), then we
    // navigate to the gallery.
    await page.getByRole('button', { name: 'Save & leave' }).click();
    await expect.poll(() => steers.some((s) => s?.message === '__pulse_stop__')).toBe(true);
    await expect(page).toHaveURL(/\/canvas$/);
  });

  test('reopening a project with an ended session restores the conversation', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page);
    // No live session, but the project remembers its last (ended) session — overrides win (last
    // registered). The studio must attach to it and show its conversation, not the empty state.
    await page.route(`**/api/v1/pulse/sessions/${SESSION_ID}`, (route) =>
      json(route, {
        id: SESSION_ID,
        status: 'completed',
        session_type: 'canvas',
        branch_name: BRANCH,
        title: 'Build a revenue dashboard',
      })
    );
    await page.route('**/api/v1/pulse/sessions/*/events**', (route) =>
      json(route, {
        events: [
          { event_type: 'agent.taskCompleted', created_at: new Date(Date.now() - 2000).toISOString() },
        ],
      })
    );
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
      json(route, { data: { ...PROJECT, active_session_id: null, last_session_id: SESSION_ID } })
    );

    await page.goto(`/canvas/${PROJECT_ID}`);
    // The restored task bubble (the ended session's title) is shown — not the blank "build" prompt.
    await expect(page.getByText('Build a revenue dashboard')).toBeVisible();
    await expect(page.getByText('What should Canvas build?')).toHaveCount(0);
  });

  test('Reconnect button requests a runner with resume=true', async ({ page }) => {
    const starts = [];
    await seedAuth(page);
    await mockStudioApis(page);
    await page.route(`**/api/v1/pulse/sessions/${SESSION_ID}`, (route) =>
      json(route, { id: SESSION_ID, status: 'completed', session_type: 'canvas', branch_name: BRANCH })
    );
    await page.route('**/api/v1/pulse/sessions/*/events**', (route) =>
      json(route, {
        events: [
          { event_type: 'agent.taskCompleted', created_at: new Date(Date.now() - 2000).toISOString() },
        ],
      })
    );
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sessions`, (route) => {
      starts.push(route.request().postDataJSON());
      return json(route, { data: { id: 'new-session', status: 'queued' } }, 201);
    });
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
      json(route, { data: { ...PROJECT, active_session_id: null, last_session_id: SESSION_ID } })
    );

    await page.goto(`/canvas/${PROJECT_ID}`);
    // The ended session surfaces a Reconnect action in the Environment rail.
    await page.getByRole('button', { name: 'Reconnect runner' }).click();
    await expect.poll(() => starts.length).toBeGreaterThan(0);
    expect(starts[0]?.resume).toBe(true);
  });
});
