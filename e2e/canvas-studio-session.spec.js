// @ts-check
/* global Buffer, window, setTimeout */
// Canvas Studio — SESSION LIFECYCLE (create vs. steer routing, CRITICAL-1 terminal guard,
// try-next, app-ready badge, layout toggles, Stop, and the live-session leave confirm).
//
// Pure UI-contract test: every backend call is stubbed via page.route, auth is a self-seeded
// fake JWT in localStorage — no live backend, no real pod/build. The page mounts at
// /canvas/{id} because VITE_CANVAS_STUDIO=1 (.env), and CanvasStudio.handleSend is the
// single create-or-steer router under test:
//   • no live session  → POST /canvas/projects/{id}/sessions (create; the prompt is the task)
//   • live session      → POST /sessions/{id}/steer
//   • terminal session  → CREATE again (its runner is gone — CRITICAL-1)
import { test, expect } from './fixtures/index.js';

const PROJECT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const SESSION_ID = '11111111-2222-4333-8444-555555555555';
const OLD_FLOW_ID = 'aaaaaaaa-1111-4333-8444-555555555555';
const NEW_FLOW_ID = 'bbbbbbbb-2222-4333-8444-555555555555';
const OLD_STAGE_SESSION_ID = 'cccccccc-3333-4333-8444-555555555555';
const NEW_STAGE_SESSION_ID = 'dddddddd-4444-4333-8444-555555555555';
const BRANCH = 'canvas/abcd1234/7c9e6679';

const BASE_PROJECT = {
  id: PROJECT_ID,
  name: 'Revenue Ops',
  prompt: 'Build a revenue dashboard',
  status: 'ready',
  host_status: 'none',
  git_branch: BRANCH,
};

const SUGGESTIONS = {
  data: ['Add a region filter', 'Make the deals table searchable', 'Export to CSV'],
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

/**
 * Stub every endpoint the studio calls. Knobs:
 *   project       — the project body returned by GET /canvas/projects/{id} (sans the {data} wrap)
 *   sessionStatus — status reported by GET /sessions/{id} ('running' = live, 'completed' = terminal)
 *   appStatus     — body for GET /sessions/{id}/app/status .data ({ ready, state, ... })
 *   creates/steers— arrays the test reads to assert which channel a prompt took
 *   holdCreate    — when true, the create endpoint never resolves (simulates a slow start so the
 *                   `starting` flag stays set — used to prove a second send is ignored)
 */
async function mockStudioApis(page, opts = {}) {
  const {
    project = BASE_PROJECT,
    sessionStatus = 'running',
    appStatus = { ready: false, state: 'preparing' },
    creates,
    steers,
    holdCreate = false,
  } = opts;

  // Generic catch-all LAST-resort for anything not matched below (discovery models, etc.).
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/pulse/canvas/models', (route) =>
    json(route, { data: [], default: null })
  );

  // SSE stream: a single comment frame keeps EventSource happy without driving state.
  await page.route('**/api/v1/pulse/sessions/*/events/stream**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' })
  );
  // Seed a COMPLETED turn so ChatSlice flips running→idle (that edge is when Try-next may show).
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
  await page.route('**/api/v1/pulse/sessions/*/app/status', (route) =>
    json(route, { data: appStatus })
  );
  await page.route('**/api/v1/pulse/sessions/*/changes**', (route) => json(route, { files: [] }));

  // Session detail: title seeds the first user bubble; status decides live vs. terminal.
  await page.route(`**/api/v1/pulse/sessions/${SESSION_ID}`, (route) =>
    json(route, {
      id: SESSION_ID,
      status: sessionStatus,
      session_type: 'canvas',
      branch_name: BRANCH,
      title: project.prompt || 'Canvas build',
    })
  );

  // Steer channel — capture every POST body so the test can assert what was sent (and to whom).
  await page.route('**/api/v1/pulse/sessions/*/steer', (route) => {
    if (route.request().method() === 'POST') {
      steers?.push({ url: route.request().url(), ...route.request().postDataJSON() });
    }
    return json(route, { ok: true });
  });

  // Project-scoped studio endpoints (must be registered BEFORE the bare project GET below).
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/versions`, (route) =>
    json(route, { data: { bound: false, versions: [] } })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/next-suggestions`, (route) =>
    json(route, SUGGESTIONS)
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sources`, (route) =>
    json(route, { data: [] })
  );
  await page.route('**/api/v1/pulse/canvas/connectors', (route) =>
    json(route, { data: [] })
  );

  // CREATE: POST /canvas/projects/{id}/sessions — the first prompt / terminal-session re-create.
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sessions`, async (route) => {
    if (route.request().method() === 'POST') {
      creates?.push(route.request().postDataJSON());
      if (holdCreate) return; // never fulfil → the slice's `starting` flag stays true
      return json(route, { data: { id: SESSION_ID, status: 'queued' } }, 201);
    }
    return json(route, { data: {} });
  });

  // Bare project GET LAST so the path-specific stubs above win.
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
    json(route, { data: project })
  );
}

// The composer textarea — its placeholder differs by state, so match the stable role.
const composer = (page) => page.getByRole('textbox').first();
const sendBtn = (page) => page.locator('button[title="Send"]');

async function typeAndSend(page, text) {
  const box = composer(page);
  await box.click();
  await box.fill(text);
  await sendBtn(page).click();
}

test.describe('Canvas Studio — session lifecycle', () => {
  // ── Positive: first prompt with NO session CREATES the session ──────────────
  test('with no active session, the first prompt POSTs /sessions (create)', async ({ page }) => {
    const creates = [];
    const steers = [];
    await seedAuth(page);
    // No active_session_id / last_session_id → the studio has no session to attach to.
    await mockStudioApis(page, { creates, steers });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // The empty state proves no session is attached yet.
    await expect(page.getByText('What should Canvas build?')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Revenue Ops' })).toBeVisible();

    await typeAndSend(page, 'Build a sales dashboard');

    // The prompt became the task on a freshly-created session — NOT a steer.
    await expect.poll(() => creates.length).toBe(1);
    expect(creates[0]?.task).toBe('Build a sales dashboard');
    expect(steers.length).toBe(0);
  });

  // ── Positive: a LIVE session STEERS (does not create) ───────────────────────
  test('with a live session, a prompt POSTs /sessions/{id}/steer (not create)', async ({ page }) => {
    const creates = [];
    const steers = [];
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running', // live runner → steerable
      creates,
      steers,
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // The attached session restores its conversation (no empty state).
    await expect(page.getByText('What should Canvas build?')).toHaveCount(0);

    await typeAndSend(page, 'Make the header sticky');

    await expect.poll(() => steers.length).toBe(1);
    expect(steers[0]?.message).toBe('Make the header sticky');
    expect(steers[0]?.url).toContain(`/sessions/${SESSION_ID}/steer`);
    // A live session must never spin up a duplicate.
    expect(creates.length).toBe(0);
  });

  // ── Positive: Try-next chips render after a completed turn + steer on click ──
  test('Try-next chips render after a completed turn and steer when clicked', async ({ page }) => {
    const steers = [];
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running',
      steers,
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // Chips are gated on: a session + a settled (idle) turn + non-empty suggestions.
    await expect(page.getByText('Try next')).toBeVisible();
    const chip = page.getByRole('button', { name: 'Make the deals table searchable' });
    await expect(chip).toBeVisible();

    await chip.click();
    // Clicking a chip IS the apply action — it rides the steer channel verbatim.
    await expect.poll(() => steers.length).toBe(1);
    expect(steers[0]?.message).toBe('Make the deals table searchable');
    expect(steers[0]?.url).toContain('/steer');
  });

  // ── Positive: app-ready badge + preview reflect app/status ──────────────────
  test('the app-ready badge and preview reflect app/status (ready → Live)', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running',
      appStatus: { ready: true, state: 'ready', pod_name: 'pod-canvas-7' },
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // The header badge reads exactly "Live" once app/status reports ready (exact:true avoids the
    // composer footer's lowercase "live session" copy).
    await expect(page.getByText('Live', { exact: true }).first()).toBeVisible();
    // A ready app auto-switches chat→split, so the live preview iframe is mounted.
    await expect(page.locator('iframe[title="studio-app-preview"]')).toBeVisible();
  });

  test('a not-ready app shows a provisioning/preparing badge (not Live)', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running',
      appStatus: { ready: false, state: 'preparing' },
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    await expect(page.getByText('Preparing…').first()).toBeVisible();
    // No "Live" badge while the app is still preparing (exact:true so the footer's lowercase
    // "live session" copy doesn't count as a match).
    await expect(page.getByText('Live', { exact: true })).toHaveCount(0);
  });

  // ── Positive: layout toggles Chat / Split / Preview ─────────────────────────
  test('layout toggles between Chat, Split and Preview', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running',
      appStatus: { ready: false, state: 'preparing' }, // not ready → no auto-switch, starts on Chat
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const previewToolbar = () => page.getByRole('tab', { name: 'Preview' }).nth(1);

    // Chat layout: only the chat column, no preview stage.
    await expect(page.getByRole('tab', { name: 'Chat' })).toHaveAttribute('data-state', 'active');
    await expect(previewToolbar()).toHaveCount(0);

    // Split: the preview stage (with its own Preview/Code toolbar) appears alongside chat.
    await page.getByRole('tab', { name: 'Split' }).click();
    await expect(page.getByRole('tab', { name: 'Split' })).toHaveAttribute('data-state', 'active');
    await expect(previewToolbar()).toBeVisible();

    // Preview-only: the layout choice persists to localStorage for this project.
    await page.getByRole('tab', { name: 'Preview' }).first().click();
    await expect(page.getByRole('tab', { name: 'Preview' }).first()).toHaveAttribute(
      'data-state',
      'active'
    );
    const saved = await page.evaluate(
      (id) => window.localStorage.getItem(`canvas-studio:layout:${id}`),
      PROJECT_ID
    );
    expect(saved).toBe('preview');
  });

  // ── Positive: Stop fires the stop action (with a confirm) ───────────────────
  test('Stop session confirms, then steers the stop sentinel', async ({ page }) => {
    const steers = [];
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running',
      steers,
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    await page.getByRole('button', { name: 'Stop session' }).click();
    // The confirm guards the destructive release.
    await expect(page.getByText('Stop this session?')).toBeVisible();
    await page.getByRole('button', { name: 'Stop session', exact: true }).last().click();

    // Stop is a control steer — the runner checkpoints + releases on the sentinel.
    await expect.poll(() => steers.some((s) => s?.message === '__pulse_stop__')).toBe(true);
  });

  // ── NEGATIVE / CRITICAL-1: a TERMINAL session re-creates (never steers) ──────
  test('CRITICAL-1: a terminal session routes the next prompt to a fresh CREATE (not steer)', async ({
    page,
  }) => {
    const creates = [];
    const steers = [];
    await seedAuth(page);
    // The project remembers its last session, but that session has ENDED (completed) — its runner
    // is gone, so a steer would be silently swallowed. The next prompt must re-create instead.
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: null, last_session_id: SESSION_ID },
      sessionStatus: 'completed', // TERMINAL
      creates,
      steers,
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // The ended session's conversation is restored read-only (its title bubble shows).
    await expect(page.getByText('Build a revenue dashboard').first()).toBeVisible();

    await typeAndSend(page, 'Add a dark mode toggle');

    // CRITICAL-1: re-create from the latest version — NOT a steer to the dead runner.
    await expect.poll(() => creates.length).toBe(1);
    expect(creates[0]?.task).toBe('Add a dark mode toggle');
    expect(steers.length).toBe(0);
  });

  // ── NEGATIVE: sending while the session is starting is ignored ──────────────
  test('sending while a create is in flight is ignored (no duplicate session)', async ({ page }) => {
    const creates = [];
    await seedAuth(page);
    // holdCreate: the create POST never resolves, so the slice `starting` flag stays set after the
    // first send. The studio reflects this by DISABLING the composer (composerDisabled =
    // !sessionId && (!projectReady || starting)) — so a second prompt physically can't be sent,
    // and handleSend's `starting` guard would reject it even if it were.
    await mockStudioApis(page, { creates, holdCreate: true });
    await page.goto(`/canvas/${PROJECT_ID}`);

    await expect(page.getByText('What should Canvas build?')).toBeVisible();

    await typeAndSend(page, 'First build');
    await expect.poll(() => creates.length).toBe(1);

    // While the create hangs the composer + send button lock so no second create can fire.
    await expect(composer(page)).toBeDisabled();
    await expect(sendBtn(page)).toBeDisabled();

    // Hold a beat to let any erroneous duplicate land, then confirm exactly one create happened.
    await page.waitForTimeout(500);
    expect(creates.length).toBe(1);
  });

  // ── NEGATIVE: a fresh project (not yet resolved) cannot create a duplicate ───
  test('the composer is disabled until the project resolves (no premature create)', async ({
    page,
  }) => {
    const creates = [];
    await seedAuth(page);
    await mockStudioApis(page, { creates });
    // Delay the project GET so `projectReady` is false on first paint — handleSend must refuse to
    // create a session before active_session_id is known (MAJOR-6: no duplicate/orphaned session).
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      return json(route, { data: BASE_PROJECT });
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    // While loading, the composer is disabled and shows the loading placeholder.
    const box = composer(page);
    await expect(box).toBeDisabled();
    await expect(box).toHaveAttribute('placeholder', /Loading project/i);

    // Once the project resolves the composer enables — and no create fired during loading.
    await expect(box).toBeEnabled({ timeout: 5000 });
    expect(creates.length).toBe(0);
  });

  // ── NEGATIVE: leaving with a LIVE session confirms before navigating ────────
  test('leaving the studio with a live session prompts a confirm before navigating', async ({
    page,
  }) => {
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running', // live → leave guard arms
    });
    await page.goto(`/canvas/${PROJECT_ID}`);
    await expect(page.getByRole('button', { name: 'Revenue Ops' })).toBeVisible();

    // The back button to the gallery is guarded while a live session is attached.
    await page.locator('button:has(.lucide-arrow-left)').first().click();
    await expect(page.getByText('Leave this build?')).toBeVisible();

    // Cancel keeps us in the studio (still at the project route, dialog closes).
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Leave this build?')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/canvas/${PROJECT_ID}$`));

    // Confirm → navigate away to the gallery.
    await page.locator('button:has(.lucide-arrow-left)').first().click();
    await expect(page.getByText('Leave this build?')).toBeVisible();
    await page.getByRole('button', { name: 'Save & leave' }).click();
    await expect(page).toHaveURL(/\/canvas$/);
  });

  test('continue after a flow keeps the prior nested timeline and opens a new flow turn', async ({
    page,
  }) => {
    const starts = [];
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: SESSION_ID },
      sessionStatus: 'running',
    });
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/flow-run`, (route) =>
      json(route, { data: { flow_run_id: OLD_FLOW_ID, status: 'failed', title: 'Data Quality' } })
    );
    await page.route(`**/api/v1/pulse/flow-runs/${OLD_FLOW_ID}`, (route) =>
      json(route, {
        run: { id: OLD_FLOW_ID, status: 'failed', current_node_id: null },
        stages: [
          {
            id: 'old-stage',
            node_id: 'canvas_dq_profiler',
            mode: 'canvas_datasource',
            session_id: OLD_STAGE_SESSION_ID,
            status: 'failed',
            created_at: new Date(Date.now() - 10_000).toISOString(),
          },
        ],
        memory: '',
      })
    );
    await page.route(`**/api/v1/pulse/flow-runs/${NEW_FLOW_ID}`, (route) =>
      json(route, {
        run: { id: NEW_FLOW_ID, status: 'running', current_node_id: 'canvas_intent' },
        stages: [
          {
            id: 'new-stage',
            node_id: 'canvas_intent',
            mode: 'canvas_intent',
            session_id: NEW_STAGE_SESSION_ID,
            status: 'running',
            created_at: new Date().toISOString(),
          },
        ],
        memory: '',
      })
    );
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sessions`, (route) => {
      starts.push(route.request().postDataJSON());
      return json(route, { data: { kind: 'flow', flow_run_id: NEW_FLOW_ID, status: 'queued' } }, 201);
    });

    await page.goto(`/#/canvas/${PROJECT_ID}`);
    await expect(page.getByTestId('flow-stage-head-canvas_dq_profiler')).toBeVisible();

    await typeAndSend(page, 'continue where we left off');

    await expect.poll(() => starts.length).toBe(1);
    expect(starts[0]?.task).toBe('continue where we left off');
    await expect(page.getByTestId('flow-stage-head-canvas_dq_profiler')).toBeVisible();
    await expect(page.getByTestId('flow-stage-head-canvas_intent')).toBeVisible();
    await expect(page.getByText(/No activity yet/i)).toHaveCount(0);
  });

  test('flow-mode Changes reads the latest stage diff, not the preview session', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page, {
      project: { ...BASE_PROJECT, active_session_id: null, last_session_id: null },
      sessionStatus: 'running',
      appStatus: { ready: true, state: 'ready', pod_name: 'pod-canvas-7' },
    });
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/flow-run`, (route) =>
      json(route, { data: { flow_run_id: OLD_FLOW_ID, status: 'running', title: 'Build' } })
    );
    await page.route(`**/api/v1/pulse/flow-runs/${OLD_FLOW_ID}`, (route) =>
      json(route, {
        run: { id: OLD_FLOW_ID, status: 'running', current_node_id: 'canvas_coder' },
        stages: [
          {
            id: 'build-stage',
            node_id: 'canvas_coder',
            mode: 'coder',
            session_id: OLD_STAGE_SESSION_ID,
            status: 'running',
            created_at: new Date().toISOString(),
          },
        ],
        memory: '',
      })
    );
    await page.route('**/api/v1/pulse/sessions/*/changes**', (route) => {
      if (route.request().url().includes(OLD_STAGE_SESSION_ID)) {
        return json(route, {
          files: [{ path: 'src/App.jsx', status: 'added', additions: 42, deletions: 0 }],
          diffs: [{ path: 'src/App.jsx', unified: '@@ -0,0 +1,1 @@\n+export default App' }],
          base: 'abc1234',
          head: BRANCH,
        });
      }
      return json(route, { files: [], diffs: [] });
    });

    await page.goto(`/#/canvas/${PROJECT_ID}`);

    await expect(page.getByText(OLD_STAGE_SESSION_ID.slice(0, 8))).toBeVisible();
    await expect(page.locator('iframe[title="studio-app-preview"]')).toBeVisible();
    await expect(page.getByText('src/App.jsx')).toBeVisible();
    await expect(page.getByText('+42')).toBeVisible();
  });
});
