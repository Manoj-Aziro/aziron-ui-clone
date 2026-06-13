// @ts-check
// Canvas — the new create flow + gallery landing (runs in the `canvas-studio` project).
//
// Verifies the P2 UI restructure deterministically (mocked backend): the /canvas landing is a
// gallery with a "Create canvas" button (no inline generate prompt), the button routes to a
// dedicated /canvas/new page, and creating there navigates into the studio. Auth is self-seeded.
import { test, expect } from './fixtures/index.js';

const NEW_PROJECT_ID = '9c1e6679-7425-40de-944b-e07fc1f90a01';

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

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const PROJECTS = [
  { id: 'p1', name: 'Revenue Ops', prompt: 'revenue', status: 'ready', host_status: 'none' },
  { id: 'p2', name: 'Support Triage', prompt: 'support', status: 'ready', host_status: 'none' },
];

async function mockApis(page, { projects = PROJECTS } = {}) {
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/pulse/canvas/models', (route) => json(route, { data: [] }));
  await page.route('**/api/v1/pulse/canvas/projects', (route) => {
    if (route.request().method() === 'POST') {
      return json(route, { data: { id: NEW_PROJECT_ID, name: 'Untitled', status: 'generating' } }, 201);
    }
    return json(route, { data: projects });
  });
  // studio page for the created project (so the post-create navigation lands somewhere stable)
  await page.route('**/api/v1/pulse/sessions/*/events/stream**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${NEW_PROJECT_ID}`, (route) =>
    json(route, { data: { id: NEW_PROJECT_ID, name: 'Untitled', status: 'generating' } })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${NEW_PROJECT_ID}/versions`, (route) =>
    json(route, { data: { bound: false, versions: [] } })
  );
}

test.describe('Canvas — create flow', () => {
  test('landing is a gallery with Create button; no inline generate prompt', async ({ page }) => {
    await seedAuth(page);
    await mockApis(page);
    await page.goto('/canvas');

    // The old hero prompt is gone.
    await expect(page.getByText('Describe the dashboard you want')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Generate dashboard' })).toHaveCount(0);

    // Gallery shows the projects + a Create button.
    await expect(page.getByText('Revenue Ops')).toBeVisible();
    await expect(page.getByText('Support Triage')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create canvas' }).first()).toBeVisible();
  });

  test('Create canvas → /canvas/new → creating navigates into the studio', async ({ page }) => {
    await seedAuth(page);
    await mockApis(page);
    await page.goto('/canvas');

    await page.getByRole('button', { name: 'Create canvas' }).first().click();
    await expect(page).toHaveURL(/\/canvas\/new$/);
    await expect(page.getByRole('heading', { name: 'Create a canvas' })).toBeVisible();
    const prompt = page.getByPlaceholder(/sales dashboard with monthly revenue/i);
    await expect(prompt).toBeVisible();

    // a starter chip fills the prompt; then create
    await page.getByRole('button', { name: 'Sales overview' }).click();
    await expect(prompt).not.toHaveValue('');
    await page.getByRole('button', { name: 'Create canvas' }).click();

    // navigates to the new project's studio
    await expect(page).toHaveURL(new RegExp(`/canvas/${NEW_PROJECT_ID}$`));
  });

  test('empty gallery shows a Create CTA', async ({ page }) => {
    await seedAuth(page);
    await mockApis(page, { projects: [] });
    await page.goto('/canvas');
    await expect(page.getByText('No canvases yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create canvas' })).toHaveCount(2); // header + empty-state
  });
});
