// @ts-check
// Canvas — the create flow + prompt-first landing (runs in the `canvas-studio` project).
//
// Verifies the create UX (mocked backend): the /canvas landing is a PROMPT-FIRST page — a hero
// composer ("What should we build?") + starter idea cards + a "Your apps" gallery (no intermediate
// /canvas/new page). "Start building" creates a DRAFT project (empty prompt — the studio composer
// / ?prompt= carries the real description) and navigates straight into the studio, passing the
// typed prompt along as ?prompt= so the studio auto-starts the build. A starter card only PREFILLS
// the composer (it must not navigate). Auth is self-seeded; no live backend is involved.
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

async function mockApis(page, { projects = PROJECTS, onCreate } = {}) {
  await page.route('**/api/**', (route) => json(route, { data: {} }));
  await page.route('**/api/v1/pulse/canvas/models', (route) => json(route, { data: [] }));
  // Accessible (shared/org) apps — empty here; the create flow only cares about "Your apps".
  await page.route('**/api/v1/pulse/canvas/accessible', (route) => json(route, { data: [] }));
  await page.route('**/api/v1/pulse/canvas/projects', (route) => {
    if (route.request().method() === 'POST') {
      onCreate?.(route.request().postDataJSON());
      // A draft create: empty prompt, status=draft.
      return json(route, { data: { id: NEW_PROJECT_ID, name: 'Untitled canvas', status: 'draft' } }, 201);
    }
    return json(route, { data: projects });
  });
  await page.route('**/api/v1/pulse/sessions/*/events/stream**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' })
  );
  // Studio boot stubs (we land here after create) — keep the page from bouncing on a stray 401.
  await page.route('**/api/v1/pulse/sessions/*/events**', (route) => json(route, { events: [] }));
  await page.route('**/api/v1/pulse/sessions/*/app/status', (route) =>
    json(route, { data: { ready: false, state: 'preparing' } })
  );
  await page.route('**/api/v1/pulse/sessions/*/changes**', (route) => json(route, { files: [] }));
  await page.route(`**/api/v1/pulse/canvas/projects/${NEW_PROJECT_ID}`, (route) =>
    json(route, { data: { id: NEW_PROJECT_ID, name: 'Untitled canvas', status: 'draft' } })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${NEW_PROJECT_ID}/versions`, (route) =>
    json(route, { data: { bound: false, versions: [] } })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${NEW_PROJECT_ID}/sources`, (route) =>
    json(route, { data: [] })
  );
  await page.route(`**/api/v1/pulse/canvas/projects/${NEW_PROJECT_ID}/next-suggestions`, (route) =>
    json(route, { data: [] })
  );
}

test.describe('Canvas — create flow', () => {
  test('landing is the prompt-first hero with a gallery; starter cards only prefill', async ({
    page,
  }) => {
    await seedAuth(page);
    await mockApis(page);
    await page.goto('/canvas');

    // Prompt-first hero (not an intermediate generate page): the composer + Start building CTA.
    await expect(page.getByRole('heading', { name: 'What should we build?' })).toBeVisible();
    const composer = page.getByPlaceholder(/dashboard of revenue by region/i);
    await expect(composer).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start building' })).toBeVisible();

    // "Your apps" gallery lists the user's projects.
    await expect(page.getByText('Your apps')).toBeVisible();
    await expect(page.getByText('Revenue Ops')).toBeVisible();

    // A starter idea card only PREFILLS the composer — it must not navigate away.
    await page.getByText('Revenue dashboard').click();
    await expect(composer).toHaveValue(/revenue dashboard/i);
    await expect(page).toHaveURL(/\/canvas$/);
  });

  test('Start building creates a draft and goes straight to the studio, carrying the prompt', async ({
    page,
  }) => {
    await seedAuth(page);
    let createdBody = null;
    await mockApis(page, { onCreate: (b) => (createdBody = b) });
    await page.goto('/canvas');

    const composer = page.getByPlaceholder(/dashboard of revenue by region/i);
    await composer.fill('A leaderboard of top contributors.');
    await page.getByRole('button', { name: 'Start building' }).click();

    // No intermediate /canvas/new page — lands directly in the studio editor with the prompt in the
    // query so the studio auto-starts the build from it.
    await expect(page).toHaveURL(
      new RegExp(`/canvas/${NEW_PROJECT_ID}\\?prompt=A%20leaderboard`)
    );
    // The draft create itself sends an EMPTY prompt (the ?prompt= / studio composer is the real one).
    await expect.poll(() => createdBody && createdBody.prompt).toBe('');
  });

  test('Start building with no prompt still creates a draft and opens the studio (no ?prompt=)', async ({
    page,
  }) => {
    await seedAuth(page);
    let createdBody = null;
    await mockApis(page, { onCreate: (b) => (createdBody = b) });
    await page.goto('/canvas');

    // Click Start building with the composer left empty.
    await page.getByRole('button', { name: 'Start building' }).click();

    // Lands in the studio with NO prompt query param (nothing to auto-start).
    await expect(page).toHaveURL(new RegExp(`/canvas/${NEW_PROJECT_ID}$`));
    await expect.poll(() => createdBody && createdBody.prompt).toBe('');
  });

  test('empty gallery keeps the prompt hero but omits the "Your apps" section', async ({ page }) => {
    await seedAuth(page);
    await mockApis(page, { projects: [] });
    await page.goto('/canvas');

    // The hero + composer are always present, even with zero apps.
    await expect(page.getByRole('heading', { name: 'What should we build?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start building' })).toBeVisible();
    // With no projects there is no "Your apps" gallery section at all.
    await expect(page.getByText('Your apps')).toHaveCount(0);
  });
});
