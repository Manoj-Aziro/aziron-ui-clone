// @ts-check
// Canvas Projects — the /canvas list/landing page (prompt-first create, project gallery, delete).
//
// Pure UI-contract test: every backend call is stubbed via page.route (no live Pulse, no real
// build). Auth is self-seeded (a fake JWT in localStorage 'aziron-auth') so neither the login
// setup project nor a live backend is needed — same pattern as canvas-studio-features.spec.js.
//
// The page (src/pages/Canvas/CanvasProjects.jsx) on mount dispatches:
//   • fetchProjects()   -> GET  /api/v1/pulse/canvas/projects
//   • fetchAccessible() -> GET  /api/v1/pulse/canvas/accessible
// "Start building" -> createProject('') -> POST /api/v1/pulse/canvas/projects, then navigates to
//   /canvas/{id}[?prompt=…]. The blank prompt is NOT carried as a query param (only a non-blank,
//   trimmed prompt is appended). Deleting a project opens a ConfirmDialog -> deleteProject(id) ->
//   DELETE /api/v1/pulse/canvas/projects/{id}.
import { test, expect } from './fixtures/index.js';

const NEW_PROJECT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

const PROJECTS = [
  { id: 'p-revenue-001', name: 'Revenue Ops', status: 'ready', published_slug: null },
  { id: 'p-support-002', name: 'Support Triage', status: 'generating', published_slug: null },
];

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

// Stub every API call the page (and the surrounding AppLayout) makes:
//   - blanket api/** glob => empty {data:{}} so layout/sidebar/notification calls never crash
//   - projects list / accessible / create POST / delete DELETE => specific stubs
/**
 * @param {import('@playwright/test').Page} page
 * @param {{ projects?: any[]; accessible?: any[]; created?: any[]; deleted?: string[];
 *           projectsStatus?: number; createStatus?: number }} [opts]
 */
async function mockProjectsApis(page, opts = {}) {
  const {
    projects = PROJECTS,
    accessible = [],
    created,
    deleted,
    projectsStatus = 200,
    createStatus = 201,
  } = opts;

  // Layout / unrelated API noise → empty envelope. Registered FIRST so the specific
  // canvas stubs below (registered later) win — Playwright matches the last-registered route.
  await page.route('**/api/**', (route) => json(route, { data: {} }));

  // GET accessible (shared/published apps the user can open but doesn't own).
  await page.route('**/api/v1/pulse/canvas/accessible', (route) =>
    json(route, { data: accessible })
  );

  // DELETE /projects/{id} — more specific than the list route; capture the id. Non-DELETE
  // verbs on this shape fall through to a benign single-project envelope.
  await page.route('**/api/v1/pulse/canvas/projects/*', (route) => {
    const method = route.request().method();
    if (method === 'DELETE') {
      const id = route.request().url().split('/').pop()?.split('?')[0] || '';
      deleted?.push(id);
      return json(route, { data: { ok: true } });
    }
    return json(route, { data: {} });
  });

  // GET list / POST create on the bare /projects collection. Registered LAST so it wins for
  // the no-trailing-segment URL.
  await page.route('**/api/v1/pulse/canvas/projects', (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      created?.push(route.request().postDataJSON());
      // createProject returns a fresh draft project; the page navigates to /canvas/{id}.
      return json(route, { data: { id: NEW_PROJECT_ID, status: 'generating' } }, createStatus);
    }
    // GET list.
    if (projectsStatus !== 200) {
      return json(route, { error: 'projects fetch failed' }, projectsStatus);
    }
    return json(route, { data: projects });
  });
}

test.describe('Canvas Projects — list / create / delete', () => {
  // ── Positive ──────────────────────────────────────────────────────────────
  test('renders the hero, prompt box, and the user project list', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page);
    await page.goto('/canvas');

    // Hero + prompt-first composer.
    await expect(page.getByRole('heading', { name: 'What should we build?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start building' })).toBeVisible();
    await expect(page.getByPlaceholder(/A dashboard of revenue by region/i)).toBeVisible();

    // The owned-projects section lists both projects from GET /projects.
    await expect(page.getByText('Your apps')).toBeVisible();
    await expect(page.getByRole('button', { name: /Revenue Ops/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Support Triage/ })).toBeVisible();
  });

  test('prompt-first create starts a project and navigates to the studio with the prompt', async ({
    page,
  }) => {
    const created = [];
    await seedAuth(page);
    await mockProjectsApis(page, { created });
    await page.goto('/canvas');

    await page.getByPlaceholder(/A dashboard of revenue by region/i).fill('A sales pipeline board');
    await page.getByRole('button', { name: 'Start building' }).click();

    // A draft project is created (POST fired) and we land in the studio with the prompt carried.
    await expect.poll(() => created.length).toBeGreaterThan(0);
    await expect(page).toHaveURL(
      new RegExp(`/canvas/${NEW_PROJECT_ID}\\?prompt=A%20sales%20pipeline%20board`)
    );
  });

  test('clicking an existing project opens its studio', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page);
    await page.goto('/canvas');

    await expect(page.getByRole('button', { name: /Revenue Ops/ })).toBeVisible();
    await page.getByRole('button', { name: /Revenue Ops/ }).click();

    await expect(page).toHaveURL(/\/canvas\/p-revenue-001$/);
  });

  test('a starter template drops its prompt into the composer', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page);
    await page.goto('/canvas');

    await page.getByRole('button', { name: /Revenue dashboard/ }).click();
    // The template's prompt text is now in the textarea (ready to tweak + build).
    await expect(page.getByPlaceholder(/A dashboard of revenue by region/i)).toHaveValue(
      /four KPI stats/
    );
  });

  test('empty state: no "Your apps" section when there are no projects', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page, { projects: [] });
    await page.goto('/canvas');

    // Hero still renders…
    await expect(page.getByRole('heading', { name: 'What should we build?' })).toBeVisible();
    // …but the owned-apps section (and its label) is absent with zero projects.
    await expect(page.getByText('Your apps')).toHaveCount(0);
  });

  test('delete with confirm removes the project (DELETE fired)', async ({ page }) => {
    const deleted = [];
    await seedAuth(page);
    await mockProjectsApis(page, { deleted });
    await page.goto('/canvas');

    const pill = page.getByRole('button', { name: /Revenue Ops/ });
    await expect(pill).toBeVisible();
    // The trash button is reveal-on-hover; hover the group first, then click it.
    await pill.hover();
    await page.getByRole('button', { name: 'Delete app' }).first().click();

    // Confirm in the dialog.
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Delete app?')).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete' }).click();

    // The DELETE went out for the right id, and the pill is gone (slice filters it out).
    await expect.poll(() => deleted).toContain('p-revenue-001');
    await expect(page.getByRole('button', { name: /Revenue Ops/ })).toHaveCount(0);
  });

  // ── Negative ──────────────────────────────────────────────────────────────
  test('blank prompt is not carried into the studio (navigates without ?prompt)', async ({
    page,
  }) => {
    const created = [];
    await seedAuth(page);
    await mockProjectsApis(page, { created });
    await page.goto('/canvas');

    // Leave the composer empty (and try whitespace too — it's trimmed away).
    await page.getByPlaceholder(/A dashboard of revenue by region/i).fill('   ');
    await page.getByRole('button', { name: 'Start building' }).click();

    await expect.poll(() => created.length).toBeGreaterThan(0);
    // We land in the studio, but the blank/whitespace prompt is NOT appended as a query param.
    await expect(page).toHaveURL(new RegExp(`/canvas/${NEW_PROJECT_ID}$`));
    expect(page.url()).not.toContain('prompt=');
  });

  test('delete can be cancelled — no DELETE is fired and the project stays', async ({ page }) => {
    const deleted = [];
    await seedAuth(page);
    await mockProjectsApis(page, { deleted });
    await page.goto('/canvas');

    const pill = page.getByRole('button', { name: /Revenue Ops/ });
    await expect(pill).toBeVisible();
    await pill.hover();
    await page.getByRole('button', { name: 'Delete app' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Delete app?')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // Dialog closed, project still listed, and crucially NO delete request was made.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Revenue Ops/ })).toBeVisible();
    // Give any (erroneous) request a beat to land, then assert none did.
    await expect.poll(() => deleted.length, { timeout: 2000 }).toBe(0);
  });

  test('a projects-list fetch error renders gracefully (no crash, no project list)', async ({
    page,
  }) => {
    await seedAuth(page);
    await mockProjectsApis(page, { projectsStatus: 500 });
    await page.goto('/canvas');

    // The page still renders its hero/composer; it just shows no owned-apps section.
    await expect(page.getByRole('heading', { name: 'What should we build?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start building' })).toBeVisible();
    await expect(page.getByText('Your apps')).toHaveCount(0);
  });
});
