// @ts-check
// Canvas Studio — GitHub-store versions + restore (runs in its own `canvas-studio` project).
//
// The studio page is data-driven, so every backend call is stubbed with page.route: the spec
// verifies the UI contract of the GitHub-backed persistence feature end-to-end — bound/unbound
// store state, the Versions panel (checkpoint tags, newest first), and the restore flow
// (confirm dialog → POST /sessions with from_version + supersede semantics handled server-side).
// Auth is self-seeded (fake JWT in localStorage) because no live backend is involved.
import { test, expect } from './fixtures/index.js';

const PROJECT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const BRANCH = 'canvas/abcd1234/7c9e6679';
const REPO = 'aziro/aziron-canvas-apps';
const SESSION_ID = '11111111-2222-4333-8444-555555555555';

const PROJECT = {
  id: PROJECT_ID,
  name: 'Revenue Ops',
  prompt: 'Build a revenue dashboard',
  status: 'ready',
  host_status: 'none',
  active_session_id: SESSION_ID,
  git_connection_id: 'c1',
  git_branch: BRANCH,
};

const VERSIONS_BOUND = {
  data: {
    bound: true,
    repo_full_name: REPO,
    branch: BRANCH,
    versions: [
      { name: 'v3', tag: `${BRANCH}/v3`, sha: 'aaa333300000000' },
      { name: 'v2', tag: `${BRANCH}/v2`, sha: 'bbb222200000000' },
      { name: 'v1', tag: `${BRANCH}/v1`, sha: 'ccc111100000000' },
    ],
  },
};

const VERSIONS_UNBOUND = { data: { bound: false, versions: [] } };

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** A structurally valid JWT whose exp is ~24h out, so the client never tries to refresh. */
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

/** Stubs every studio API; `versionsBody` controls the GitHub-store state. */
async function mockStudioApis(page, { versionsBody = VERSIONS_BOUND } = {}) {
  // Catch-all FIRST (Playwright matches routes newest-first, so specific stubs below win):
  // any boot-time call this spec doesn't care about gets an empty 200 — a stray 401 from a
  // live local backend would otherwise trip the axios interceptor and bounce us to /login.
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  // SSE stream: a comment frame then EOF — EventSource just reconnects; the spec
  // asserts nothing about the live timeline.
  await page.route('**/api/v1/pulse/sessions/*/events/stream**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' })
  );
  await page.route('**/api/v1/pulse/sessions/*/events**', (route) => json(route, { events: [] }));
  await page.route(`**/api/v1/pulse/sessions/${SESSION_ID}`, (route) =>
    json(route, {
      id: SESSION_ID,
      status: 'running',
      session_type: 'canvas',
      branch_name: BRANCH,
    })
  );
  await page.route('**/api/v1/pulse/sessions/*/app/status', (route) =>
    json(route, { data: { ready: false, state: 'preparing' } })
  );
  await page.route('**/api/v1/pulse/sessions/*/changes**', (route) => json(route, { files: [] }));
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}`, (route) =>
    json(route, { data: PROJECT })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/versions`, (route) =>
    json(route, versionsBody)
  );
}

test.describe('Canvas Studio — GitHub-store versions', () => {
  test('bound project shows the store, branch and version tags (newest first)', async ({
    page,
  }) => {
    await seedAuth(page);
    await mockStudioApis(page);
    await page.goto(`/canvas/${PROJECT_ID}`);

    // Environment panel reflects the GitHub store: per-app branch + auto-sync + repo row.
    await expect(page.getByText(BRANCH).first()).toBeVisible();
    await expect(page.getByText('auto-synced')).toBeVisible();
    await expect(page.getByTestId('github-store-row')).toContainText(REPO);

    // Versions panel: newest first, latest pinned, older ones restorable.
    const panel = page.getByTestId('versions-panel');
    await expect(panel).toBeVisible();
    const rows = panel.locator('[data-testid^="version-row-"]');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('v3');
    await expect(rows.nth(0)).toContainText('latest');
    await expect(rows.nth(0)).toContainText('aaa3333');
    await expect(rows.nth(2)).toContainText('v1');
    await expect(page.getByRole('button', { name: 'Restore v2' })).toBeVisible();
    // The latest version is never restorable (it IS the current state).
    await expect(page.getByRole('button', { name: 'Restore v3' })).toHaveCount(0);

    // Actions reflect auto-sync instead of the legacy attach-repo hint.
    await expect(page.getByRole('button', { name: 'Synced to GitHub' })).toBeVisible();
  });

  test('restore flow confirms, then starts a session from the version tag', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page);

    let startBody = null;
    await page.route(`**/api/v1/pulse/canvas/projects/${PROJECT_ID}/sessions`, (route) => {
      startBody = route.request().postDataJSON();
      return json(
        route,
        { data: { id: '99999999-8888-4777-a666-555555555555', status: 'queued' } },
        201
      );
    });

    await page.goto(`/canvas/${PROJECT_ID}`);
    await page.getByRole('button', { name: 'Restore v2' }).click();

    // Confirm dialog explains the no-loss semantics before anything happens.
    await expect(page.getByText('Restore v2?')).toBeVisible();
    await expect(page.getByText(/every newer version stays restorable/i)).toBeVisible();
    await page.getByRole('button', { name: 'Restore version' }).click();

    // The start request carries the full tag — the backend seeds the new session from it.
    await expect.poll(() => startBody && startBody.from_version).toBe(`${BRANCH}/v2`);
    expect(startBody.task).toContain('v2');
    await expect(page.getByText(/Restoring v2/i)).toBeVisible();
  });

  test('bound project with GitHub unreachable shows the outage note, not "Not linked"', async ({
    page,
  }) => {
    await seedAuth(page);
    await mockStudioApis(page, {
      versionsBody: {
        data: {
          bound: true,
          branch: BRANCH,
          versions: [],
          error: 'GitHub is unreachable right now — versions are temporarily unavailable',
        },
      },
    });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const panel = page.getByTestId('versions-panel');
    await expect(panel).toContainText('GitHub is unreachable right now');
    await expect(panel).not.toContainText('Not linked');
    await expect(panel.locator('[data-testid^="version-row-"]')).toHaveCount(0);
  });

  test('unbound project shows the local-only hint instead of versions', async ({ page }) => {
    await seedAuth(page);
    await mockStudioApis(page, { versionsBody: VERSIONS_UNBOUND });
    await page.goto(`/canvas/${PROJECT_ID}`);

    const panel = page.getByTestId('versions-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Not linked to the org canvas repo');
    await expect(panel.locator('[data-testid^="version-row-"]')).toHaveCount(0);
    await expect(page.getByText('seeded from starter')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Commit & push' })).toBeVisible();
  });
});
