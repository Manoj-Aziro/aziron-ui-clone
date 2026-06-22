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
//   trimmed prompt is appended). Image attachments are selected locally and passed to Studio through
//   a short sessionStorage token. Deleting a project opens a ConfirmDialog -> deleteProject(id) ->
//   DELETE /api/v1/pulse/canvas/projects/{id}.
import { test, expect } from './fixtures/index.js';

const NEW_PROJECT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

const PROJECTS = [
  {
    id: 'p-revenue-001',
    name: 'Revenue Ops',
    prompt: 'Revenue dashboard',
    status: 'ready',
    host_status: 'live',
    published_slug: null,
  },
  {
    id: 'p-support-002',
    name: 'Support Triage',
    prompt: 'Support queue',
    status: 'generating',
    active_session_id: 'session-support',
    published_slug: null,
  },
  {
    id: 'p-draft-003',
    name: 'Draft Canvas',
    prompt: 'Draft app',
    status: 'draft',
    published_slug: null,
  },
];

const ACCESSIBLE = [
  {
    id: 'shared-analytics',
    name: 'Shared Analytics',
    prompt: 'Published finance view',
    status: 'ready',
    published_slug: 'shared-analytics',
  },
];

const CONNECTORS = [
  { name: 'PostgreSQL', sub: 'SQL database', icon: 'database', kind: 'sql', state: 'ready' },
  { name: 'Jira', sub: 'Issues and projects', icon: 'square-kanban', kind: 'rest', state: 'soon' },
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
 *           sourcesAdded?: any[];
 *           projectsStatus?: number; createStatus?: number }} [opts]
 */
async function mockProjectsApis(page, opts = {}) {
  const {
    projects = PROJECTS,
    accessible = [],
    created,
    deleted,
    sourcesAdded,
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

  await page.route('**/api/v1/pulse/canvas/connectors', (route) =>
    json(route, { data: CONNECTORS })
  );

  await page.route('**/api/v1/app-connections', (route) =>
    json(route, {
      connections: [
        {
          id: 'conn-pg-1',
          provider: 'postgres',
          status: 'active',
          account_email: 'warehouse@aziro.com',
          metadata: { database: 'aziron_invoice', host: '172.30.36.100' },
        },
      ],
    })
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

  await page.route('**/api/v1/pulse/canvas/projects/*/sources', (route) => {
    if (route.request().method() === 'POST') {
      sourcesAdded?.push(route.request().postDataJSON());
      return json(route, { data: sourcesAdded || [] });
    }
    return json(route, { data: [] });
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
    await expect(page.locator('[title="Generation model"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add data source' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Attach image', exact: true })).toBeVisible();
    await expect(page.locator('input[type="file"][accept="image/*"]')).toBeAttached();
    await expect(page.getByText('Executive scorecard')).toBeVisible();
    await expect(page.getByText('Incident command center')).toBeVisible();
    await expect(page.getByText('Available data')).toBeVisible();
    await expect(page.getByText('PostgreSQL')).toBeVisible();

    // The owned-projects section lists both projects from GET /projects.
    const ownedGrid = page.getByTestId('canvas-owned-grid');
    await expect(ownedGrid.getByRole('button', { name: /Revenue Ops/ })).toBeVisible();
    await expect(ownedGrid.getByRole('button', { name: /Support Triage/ })).toBeVisible();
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

  test('image attachments render as chips and are handed to Studio through an image token', async ({
    page,
  }) => {
    const created = [];
    await seedAuth(page);
    await mockProjectsApis(page, { created });
    await page.goto('/canvas');

    await page.getByPlaceholder(/A dashboard of revenue by region/i).fill('Build from this mockup');
    await page.locator('input[type="file"][accept="image/*"]').setInputFiles({
      name: 'mockup.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake image'),
    });
    await expect(page.getByText('mockup.png')).toBeVisible();

    await page.getByRole('button', { name: 'Start building' }).click();

    await expect.poll(() => created.length).toBeGreaterThan(0);
    await expect(page).toHaveURL(new RegExp(`/canvas/${NEW_PROJECT_ID}\\?prompt=`));
    const destination = decodeURIComponent(page.url());
    expect(destination).toContain('Build from this mockup');
    expect(destination).toContain('imageToken=');
    expect(destination).not.toContain('Attached image references');
  });

  test('clicking an existing project opens its studio', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page);
    await page.goto('/canvas');

    const app = page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Revenue Ops/ });
    await expect(app).toBeVisible();
    await app.click();

    await expect(page).toHaveURL(/\/canvas\/p-revenue-001$/);
  });

  test('a starter template drops its prompt into the composer', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page);
    await page.goto('/canvas');

    await page.getByTestId('canvas-template-revenue-dashboard').click();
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
    // ...but the workspace has no owned-app grid yet.
    await expect(page.getByText('No apps yet')).toBeVisible();
    await expect(page.getByTestId('canvas-owned-grid')).toHaveCount(0);
  });

  test('shared apps render and open through their published URL', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page, { accessible: ACCESSIBLE });
    await page.goto('/canvas');

    const sharedGrid = page.getByTestId('canvas-shared-grid');
    await expect(sharedGrid.getByRole('button', { name: /Shared Analytics/ })).toBeVisible();
    await sharedGrid.getByRole('button', { name: /Shared Analytics/ }).click();

    await expect(page).toHaveURL(/\/canvas\/p\/shared-analytics$/);
  });

  test('search, status filter, and sort refine the app workspace', async ({ page }) => {
    await seedAuth(page);
    await mockProjectsApis(page, { accessible: ACCESSIBLE });
    await page.goto('/canvas');

    const search = page.getByPlaceholder('Search apps');
    await search.fill('support');
    await expect(
      page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Support Triage/ })
    ).toBeVisible();
    await expect(
      page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Revenue Ops/ })
    ).toHaveCount(0);
    await expect(page.getByTestId('canvas-shared-grid')).toHaveCount(0);

    await search.fill('');
    await page.getByRole('button', { name: 'Filter by Building' }).click();
    await expect(
      page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Support Triage/ })
    ).toBeVisible();
    await expect(
      page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Draft Canvas/ })
    ).toHaveCount(0);

    await page.getByLabel('Sort apps').selectOption('name');
    await expect(page.getByLabel('Sort apps')).toHaveValue('name');
  });

  test('selected sources are attached before Studio navigation', async ({ page }) => {
    const created = [];
    const sourcesAdded = [];
    await seedAuth(page);
    await mockProjectsApis(page, { created, sourcesAdded });
    await page.goto('/canvas');

    await page.getByRole('button', { name: 'Add data source' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('PostgreSQL')).toBeVisible();
    await sheet.getByRole('button', { name: 'Select' }).click();
    await sheet.getByRole('button', { name: /warehouse@aziro\.com/ }).click();
    await sheet.getByRole('button', { name: 'Add source' }).click();
    await expect(page.getByText('aziron_invoice_36_100')).toBeVisible();

    await page.getByRole('button', { name: 'Start building' }).click();

    await expect.poll(() => created.length).toBeGreaterThan(0);
    await expect.poll(() => sourcesAdded.length).toBeGreaterThan(0);
    expect(sourcesAdded[0]).toMatchObject({
      kind: 'sql',
      connRef: 'conn-pg-1',
      provider: 'postgres',
      driver: 'postgres',
      name: 'aziron_invoice_36_100',
    });
    await expect(page).toHaveURL(new RegExp(`/canvas/${NEW_PROJECT_ID}$`));
  });

  test('delete with confirm removes the project (DELETE fired)', async ({ page }) => {
    const deleted = [];
    await seedAuth(page);
    await mockProjectsApis(page, { deleted });
    await page.goto('/canvas');

    const pill = page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Revenue Ops/ });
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
    await expect(
      page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Revenue Ops/ })
    ).toHaveCount(0);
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

    const pill = page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Revenue Ops/ });
    await expect(pill).toBeVisible();
    await pill.hover();
    await page.getByRole('button', { name: 'Delete app' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Delete app?')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // Dialog closed, project still listed, and crucially NO delete request was made.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByTestId('canvas-owned-grid').getByRole('button', { name: /Revenue Ops/ })
    ).toBeVisible();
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
    await expect(page.getByText('No apps yet')).toBeVisible();
    await expect(page.getByTestId('canvas-owned-grid')).toHaveCount(0);
  });
});
