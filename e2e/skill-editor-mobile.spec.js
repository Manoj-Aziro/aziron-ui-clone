// @ts-check
/* global window, Buffer, URL, document */
import { test, expect } from './fixtures/index.js';

// Self-seeded auth (no login dependency) + fully mocked skill APIs, mirroring the
// skill-mock pattern. These tests pin the responsive behaviour of the skill detail
// (editor) page: on phones the explorer / editor / releases panes must collapse into
// one switchable pane so skill files and their contents stay readable, while the
// desktop three-pane layout is unchanged.

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;
}

const SKILL_ID = 'sk-mobile';
const SLUG = 'mobile-skill';

const seedAuth = async (page) => {
  const token = makeJwt({ sub: 'skill-e2e', exp: Math.floor(Date.now() / 1000) + 3600 });
  const state = {
    token,
    refreshToken: 'skill-e2e-refresh',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'skill-e2e@aziron.local',
      first_name: 'Skill',
      last_name: 'E2E',
      role: 'user',
      groups: [],
    },
  };
  await page.addInitScript((s) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(s));
    window.localStorage.setItem('aziron:left-sidebar-open', 'false');
  }, state);
};

const SKILL_DETAIL = {
  id: SKILL_ID,
  slug: SLUG,
  name: 'Mobile Skill',
  description: 'A skill used to pin the responsive editor layout.',
  visibility: 'private',
  latest_version: '1.0.0',
  files: [
    {
      file_path: `${SLUG}/SKILL.md`,
      content: `---\nname: ${SLUG}\ndescription: responsive check\n---\n# Mobile Skill overview body`,
      is_executable: false,
    },
    {
      file_path: `${SLUG}/scripts/run.sh`,
      content: '#!/usr/bin/env bash\necho "run from scripts"\n',
      is_executable: true,
    },
    {
      file_path: `${SLUG}/docs/readme.md`,
      content: '# Readme\n\nDocs body for the mobile skill.\n',
      is_executable: false,
    },
  ],
};

const VERSIONS = [
  {
    id: `${SKILL_ID}-v1`,
    version: '1.0.0',
    release_notes: 'Initial release.',
    created_at: '2026-06-01T00:00:00Z',
    sha256: 'abc123',
  },
];

const mockApi = async (page) => {
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 200,
      json: { items: [], data: [], skills: [], agents: [], flows: [], notifications: [] },
    })
  );

  await page.route('**/api/v1/skills**', async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.endsWith('/versions')) {
      return route.fulfill({ json: { versions: VERSIONS } });
    }

    if (/\/api\/v1\/skills\/[^/]+$/.test(path)) {
      return route.fulfill({ json: SKILL_DETAIL });
    }

    return route.fulfill({ json: { skills: [SKILL_DETAIL], total: 1, limit: 100, offset: 0 } });
  });
};

const explorer = (page) => page.getByRole('complementary').filter({ hasText: 'Files' }).first();
const releases = (page) => page.getByRole('complementary').filter({ hasText: 'Releases' }).first();
const pane = (page, name) => page.getByRole('tab', { name });

const openEditor = async (page) => {
  await page.goto(`/skills/${SKILL_ID}/edit`);
  await expect(page.getByRole('button', { name: 'Back to Skills' })).toBeVisible({
    timeout: 20000,
  });
};

test.describe('Skill detail page — desktop layout', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await mockApi(page);
  });

  test('keeps the three-pane layout and shows no mobile pane switcher', async ({ page }) => {
    await openEditor(page);

    await expect(explorer(page)).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Editor' })).toHaveCount(0);
    await expect(releases(page)).toBeVisible();
    await expect(page.getByText('Mobile Skill overview body')).toBeVisible();

    await page.getByRole('button', { name: 'scripts' }).click();
    await page.getByRole('button', { name: 'run.sh' }).click();
    await expect(page.getByText('run from scripts')).toBeVisible();
  });
});

test.describe('Skill detail page — tablet layout', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await mockApi(page);
  });

  test('uses the single-pane switcher so the editor is not squeezed by both rails', async ({
    page,
  }) => {
    await openEditor(page);

    await expect(pane(page, 'Editor')).toBeVisible();
    await expect(explorer(page)).toBeHidden();
    await expect(releases(page)).toBeHidden();

    // The editor gets the full content width instead of the ~120px left over
    // when the explorer and releases rails are both docked.
    // .last() — the app shell also renders a <main>; the editor pane is nested inside it.
    const editorWidth = await page
      .getByRole('main')
      .last()
      .evaluate((node) => node.getBoundingClientRect().width);
    expect(editorWidth).toBeGreaterThan(600);
  });
});

test.describe('Skill detail page — phone layout', () => {
  // Pixel-7-sized viewport with touch. Spread of a full device preset is rejected
  // inside a describe group (it would force a new worker), so only the context
  // options that matter for layout are set here.
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });

  test.beforeEach(async ({ page }) => {
    await seedAuth(page);
    await mockApi(page);
  });

  test('opens on the file content and never scrolls the page sideways', async ({ page }) => {
    await openEditor(page);

    // File content is readable straight away.
    await expect(page.getByText('Mobile Skill overview body')).toBeVisible();
    // The explorer and releases panes are not competing for the same row.
    await expect(explorer(page)).toBeHidden();
    await expect(releases(page)).toBeHidden();

    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflows).toBe(false);
  });

  test('switches to the file tree and opens a nested file back into the editor', async ({
    page,
  }) => {
    await openEditor(page);

    await pane(page, 'Files').click();
    await expect(explorer(page)).toBeVisible();

    // Row actions are tappable without hover on touch layouts.
    await expect(page.getByRole('button', { name: 'SKILL.md' })).toBeVisible();
    await expect(explorer(page).getByRole('button', { name: 'Rename' }).first()).toBeVisible();

    await page.getByRole('button', { name: 'docs' }).click();
    await page.getByRole('button', { name: 'readme.md' }).click();

    // Selecting a file returns to the editor pane with that file's contents.
    await expect(explorer(page)).toBeHidden();
    await expect(page.getByText('Docs body for the mobile skill.')).toBeVisible();
  });

  test('shows releases in their own pane', async ({ page }) => {
    await openEditor(page);

    await pane(page, 'Releases').click();

    await expect(releases(page)).toBeVisible();
    await expect(releases(page).getByRole('button', { name: 'Collapse releases' })).toHaveCount(0);
    await expect(releases(page).getByText('v1.0.0')).toBeVisible();
    await expect(page.getByText('Mobile Skill overview body')).toBeHidden();
  });
});
